import { Inject, Injectable } from '@nestjs/common';
import { ALMACENAMIENTO, type Almacenamiento } from '../../medios/index.js';
import type { FotoAdmin } from '../dominio/foto-admin.js';
import type { ConsultaProductosAdmin, ProductoAdmin, ProductoListado } from '../dominio/producto-admin.js';
import { REPOSITORIO_CATALOGO_ADMIN, type RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';

export interface ProductoListadoConUrl extends Omit<ProductoListado, 'claveFotoPortada'> {
  /** URL pública de la portada, o `null` si el producto no tiene fotos. */
  readonly urlPortada: string | null;
}

export interface FotoConUrl extends Omit<FotoAdmin, 'claveArchivo' | 'productoId'> {
  readonly url: string;
}

export interface ProductoConFotos extends ProductoAdmin {
  readonly fotos: readonly FotoConUrl[];
}

/**
 * Lectura del back office (CAT22): el listado paginado con la URL de la portada y el detalle con sus fotos en orden. Las
 * URLs salen del puerto de almacenamiento (MED1: la base solo guarda claves de objeto). Solo lee: no toca la caché.
 */
@Injectable()
export class ConsultarProductosAdmin {
  constructor(
    @Inject(REPOSITORIO_CATALOGO_ADMIN) private readonly repositorio: RepositorioCatalogoAdmin,
    @Inject(ALMACENAMIENTO) private readonly almacenamiento: Almacenamiento,
  ) {}

  async listar(consulta: ConsultaProductosAdmin): Promise<{ readonly productos: readonly ProductoListadoConUrl[]; readonly total: number }> {
    const { productos, total } = await this.repositorio.listarProductos(consulta);
    const conUrl = await Promise.all(
      productos.map(async ({ claveFotoPortada, ...resto }) => ({
        ...resto,
        urlPortada: claveFotoPortada === null ? null : await this.almacenamiento.obtenerUrl(claveFotoPortada),
      })),
    );
    return { productos: conUrl, total };
  }

  /** `null` si el producto no existe (la interfaz responde `404 producto-no-encontrado`). */
  async obtener(id: string): Promise<ProductoConFotos | null> {
    const producto = await this.repositorio.obtenerProducto(id);
    if (producto === null) return null;
    return { ...producto, fotos: await this.conUrl(await this.repositorio.listarFotos(id)) };
  }

  /** Las fotos tal como las ve el cliente: sin la clave de objeto y con su URL pública. */
  async conUrl(fotos: readonly FotoAdmin[]): Promise<readonly FotoConUrl[]> {
    return Promise.all(
      fotos.map(async ({ id, orden, esPortada, angulo, claveArchivo }) => ({
        id,
        orden,
        esPortada,
        angulo,
        url: await this.almacenamiento.obtenerUrl(claveArchivo),
      })),
    );
  }
}
