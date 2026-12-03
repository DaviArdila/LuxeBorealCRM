import type { ProductoAdmin } from '../dominio/producto-admin.js';
import type { ProductoNormalizado } from '../dominio/validar-producto.js';

/** Token de inyección del puerto {@link RepositorioCatalogoAdmin} (design.md D1). */
export const REPOSITORIO_CATALOGO_ADMIN = Symbol('REPOSITORIO_CATALOGO_ADMIN');

/** Lo que una edición escribe: el SKU no cambia (CAT17), así que no viaja. */
export type DatosProductoEditable = Omit<ProductoNormalizado, 'sku'> & { readonly activo: boolean };

/**
 * Escritura de productos para la API de administración (CAT16, CAT17, design.md D1). Es un puerto aparte de
 * `RepositorioProducto`, que sirve al bot: la ficha, la búsqueda y la caché no pueden romperse por la escritura. Cada
 * operación escribe `actualizado` con la fecha que recibe (el `Clock` del caso de uso, D3) y devuelve la razón en vez de
 * lanzar cuando una regla de datos falla.
 */
export interface RepositorioCatalogoAdmin {
  /** Crea el producto inactivo y sin fotos; el SKU ya viene en mayúsculas. Un SKU existente, activo o no, es `sku-duplicado`. */
  crearProducto(datos: ProductoNormalizado, ahora: Date): Promise<ProductoAdmin | 'sku-duplicado'>;
  obtenerProducto(id: string): Promise<ProductoAdmin | null>;
  /**
   * Escribe los campos solo si `actualizado` en la base sigue siendo `actualizadoLeido` (bloqueo optimista, D3). Activar un
   * producto inactivo sin fotos en la base es `sin-fotos` y no escribe nada (CAT17); desactivar siempre se permite.
   */
  editarProducto(
    id: string,
    datos: DatosProductoEditable,
    actualizadoLeido: Date,
    ahora: Date,
  ): Promise<ProductoAdmin | 'inexistente' | 'modificado' | 'sin-fotos'>;
}
