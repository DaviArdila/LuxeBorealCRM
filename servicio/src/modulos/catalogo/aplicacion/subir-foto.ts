import { Inject, Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { ALMACENAMIENTO, redimensionarFoto, type Almacenamiento } from '../../medios/index.js';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import { ANGULOS_FOTO, esAnguloFoto } from '../dominio/angulo-foto.js';
import { MAX_FOTOS_PRODUCTO, type FotoAdmin } from '../dominio/foto-admin.js';
import { CACHE_CATALOGO, type CacheCatalogo } from '../puertos/cache-catalogo.js';
import { REPOSITORIO_CATALOGO_ADMIN, type RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';
import { generarUuidV7 } from './generar-uuid-v7.js';
import { invalidarTrasEscritura } from './invalidar-tras-escritura.js';

const FORMATOS_ADMITIDOS: readonly string[] = ['jpeg', 'png', 'webp'];

export type ResultadoSubirFoto =
  | { readonly ok: true; readonly foto: FotoAdmin }
  | { readonly ok: false; readonly razon: 'inexistente' | 'limite-fotos' }
  | { readonly ok: false; readonly razon: 'invalida'; readonly motivo: string };

/**
 * Sube una foto a un producto (CAT19, D5): comprueba por el contenido que sea JPEG, PNG o WebP, la redimensiona (MED6), guarda
 * el objeto en `productos/<productoId>/<fotoId>.jpg` y solo entonces crea la fila, que decide el límite de 6 y la portada. Si la
 * fila no se puede guardar, borra el objeto (mejor esfuerzo, con `warn`). Descarta la caché del bot tras confirmar (CAT18). El
 * tope de 10 MB es del interceptor de la interfaz. La interfaz traduce `invalida` a `422 foto-invalida`, `limite-fotos` a `409`
 * e `inexistente` a `404`. Nunca escribe nombres de archivo ni textos en logs (R14).
 */
@Injectable()
export class SubirFoto {
  private readonly logger = new Logger(SubirFoto.name);

  constructor(
    @Inject(REPOSITORIO_CATALOGO_ADMIN) private readonly repositorio: RepositorioCatalogoAdmin,
    @Inject(ALMACENAMIENTO) private readonly almacenamiento: Almacenamiento,
    @Inject(CACHE_CATALOGO) private readonly cache: CacheCatalogo,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async ejecutar(productoId: string, archivo: Buffer, angulo?: string): Promise<ResultadoSubirFoto> {
    const producto = await this.repositorio.obtenerProducto(productoId);
    if (producto === null) return { ok: false, razon: 'inexistente' };
    if (producto.totalFotos >= MAX_FOTOS_PRODUCTO) return { ok: false, razon: 'limite-fotos' };
    if (angulo !== undefined && !esAnguloFoto(angulo)) {
      return { ok: false, razon: 'invalida', motivo: `El ángulo no es válido; los admitidos son: ${ANGULOS_FOTO.join(', ')}.` };
    }
    if (!(await esImagenAdmitida(archivo))) {
      return { ok: false, razon: 'invalida', motivo: 'El archivo no es una imagen JPEG, PNG o WebP.' };
    }

    const ahora = this.clock.ahora();
    const fotoId = generarUuidV7(ahora.getTime());
    const claveArchivo = `productos/${productoId}/${fotoId}.jpg`;
    await this.almacenamiento.guardar(claveArchivo, await redimensionarFoto(archivo), 'image/jpeg');

    let resultado: Awaited<ReturnType<RepositorioCatalogoAdmin['agregarFoto']>>;
    try {
      resultado = await this.repositorio.agregarFoto(productoId, { id: fotoId, claveArchivo, angulo: angulo ?? null }, ahora);
    } catch (error) {
      await this.borrarObjetoHuerfano(claveArchivo, productoId);
      throw error;
    }
    if (typeof resultado === 'string') {
      await this.borrarObjetoHuerfano(claveArchivo, productoId);
      return { ok: false, razon: resultado };
    }
    await invalidarTrasEscritura(this.cache, this.logger, productoId);
    return { ok: true, foto: resultado };
  }

  private async borrarObjetoHuerfano(claveArchivo: string, productoId: string): Promise<void> {
    try {
      await this.almacenamiento.eliminar(claveArchivo);
    } catch {
      this.logger.warn({ evento: 'catalogo.objeto-foto-huerfano', productoId, claveArchivo });
    }
  }
}

/** El tipo se decide por el contenido y no por la extensión ni por el `Content-Type` que declare el cliente (CAT19). */
async function esImagenAdmitida(archivo: Buffer): Promise<boolean> {
  try {
    const { format } = await sharp(archivo).metadata();
    return format !== undefined && FORMATOS_ADMITIDOS.includes(format);
  } catch {
    return false;
  }
}
