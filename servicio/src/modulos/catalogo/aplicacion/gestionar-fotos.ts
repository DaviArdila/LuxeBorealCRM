import { Inject, Injectable, Logger } from '@nestjs/common';
import { ALMACENAMIENTO, type Almacenamiento } from '../../medios/index.js';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import { ANGULOS_FOTO, esAnguloFoto } from '../dominio/angulo-foto.js';
import type { FotoAdmin } from '../dominio/foto-admin.js';
import { CACHE_CATALOGO, type CacheCatalogo } from '../puertos/cache-catalogo.js';
import { REPOSITORIO_CATALOGO_ADMIN, type RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';
import { invalidarTrasEscritura } from './invalidar-tras-escritura.js';

export type ResultadoFotos =
  | { readonly ok: true; readonly fotos: readonly FotoAdmin[] }
  | { readonly ok: false; readonly razon: 'inexistente' | 'orden-invalido' }
  | { readonly ok: false; readonly razon: 'invalida'; readonly motivo: string };

export type ResultadoBorrarFoto = { readonly ok: true } | { readonly ok: false; readonly razon: 'inexistente' | 'sin-fotos' };

/**
 * Cambia el ángulo, marca la portada, ordena y borra las fotos de un producto (CAT20). Cada operación descarta la caché del bot
 * tras confirmar (CAT18). Borrar quita primero la fila y, ya confirmada, el objeto del almacenamiento: si el objeto no se puede
 * borrar queda huérfano con un `warn` y nada lo referencia (D5). La interfaz traduce `inexistente` a `404`, `invalida` y
 * `orden-invalido` a `422` y `sin-fotos` a `409 producto-sin-fotos`. Nunca escribe textos en logs (R14).
 */
@Injectable()
export class GestionarFotos {
  private readonly logger = new Logger(GestionarFotos.name);

  constructor(
    @Inject(REPOSITORIO_CATALOGO_ADMIN) private readonly repositorio: RepositorioCatalogoAdmin,
    @Inject(ALMACENAMIENTO) private readonly almacenamiento: Almacenamiento,
    @Inject(CACHE_CATALOGO) private readonly cache: CacheCatalogo,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** `null` quita el ángulo; uno desconocido es `invalida` con los admitidos en el motivo. */
  async cambiarAngulo(productoId: string, fotoId: string, angulo: string | null): Promise<ResultadoFotos> {
    if (angulo !== null && !esAnguloFoto(angulo)) {
      return { ok: false, razon: 'invalida', motivo: `El ángulo no es válido; los admitidos son: ${ANGULOS_FOTO.join(', ')}.` };
    }
    return this.confirmar(productoId, await this.repositorio.cambiarAngulo(productoId, fotoId, angulo, this.clock.ahora()));
  }

  async marcarPortada(productoId: string, fotoId: string): Promise<ResultadoFotos> {
    return this.confirmar(productoId, await this.repositorio.marcarPortada(productoId, fotoId, this.clock.ahora()));
  }

  async ordenar(productoId: string, ids: readonly string[]): Promise<ResultadoFotos> {
    return this.confirmar(productoId, await this.repositorio.guardarOrden(productoId, ids, this.clock.ahora()));
  }

  async borrar(productoId: string, fotoId: string): Promise<ResultadoBorrarFoto> {
    const resultado = await this.repositorio.borrarFoto(productoId, fotoId, this.clock.ahora());
    if (typeof resultado === 'string') return { ok: false, razon: resultado };
    try {
      await this.almacenamiento.eliminar(resultado.claveArchivo);
    } catch {
      this.logger.warn({ evento: 'catalogo.objeto-foto-huerfano', productoId, claveArchivo: resultado.claveArchivo });
    }
    await invalidarTrasEscritura(this.cache, this.logger, productoId);
    return { ok: true };
  }

  private async confirmar(productoId: string, resultado: readonly FotoAdmin[] | 'inexistente' | 'orden-invalido'): Promise<ResultadoFotos> {
    if (typeof resultado === 'string') return { ok: false, razon: resultado };
    await invalidarTrasEscritura(this.cache, this.logger, productoId);
    return { ok: true, fotos: resultado };
  }
}
