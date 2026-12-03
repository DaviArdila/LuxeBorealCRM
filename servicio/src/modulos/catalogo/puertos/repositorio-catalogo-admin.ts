import type { FotoAdmin } from '../dominio/foto-admin.js';
import type { ConsultaProductosAdmin, ProductoAdmin, ProductoListado } from '../dominio/producto-admin.js';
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
  /** Productos activos e inactivos por nombre y id, con búsqueda por nombre o SKU sin mayúsculas ni tildes (CAT22). */
  listarProductos(consulta: ConsultaProductosAdmin): Promise<{ readonly productos: readonly ProductoListado[]; readonly total: number }>;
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

  /** Las fotos del producto por `orden`; vacío si no tiene o no existe. */
  listarFotos(productoId: string): Promise<readonly FotoAdmin[]>;
  /**
   * Agrega la foto al final dentro de una transacción que bloquea el producto: con 6 fotos es `limite-fotos` y la primera
   * queda como portada (CAT19). El objeto ya está en el almacenamiento (D5): si esto falla, quien llama lo borra.
   */
  agregarFoto(
    productoId: string,
    foto: { readonly id: string; readonly claveArchivo: string; readonly angulo: string | null },
    ahora: Date,
  ): Promise<FotoAdmin | 'inexistente' | 'limite-fotos'>;
  /** Cambia el ángulo (o lo quita con `null`) de una foto del producto. */
  cambiarAngulo(productoId: string, fotoId: string, angulo: string | null, ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente'>;
  /** Deja esa foto como la única portada del producto (CAT20). */
  marcarPortada(productoId: string, fotoId: string, ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente'>;
  /** Guarda el orden enviado, que debe contener exactamente las fotos del producto, sin repetir (CAT20). */
  guardarOrden(productoId: string, ids: readonly string[], ahora: Date): Promise<readonly FotoAdmin[] | 'inexistente' | 'orden-invalido'>;
  /**
   * Borra solo la fila: la última foto de un producto activo es `sin-fotos` y no se borra; si era la portada, la siguiente en
   * orden pasa a serlo (CAT20). Devuelve la clave del objeto para que quien llama lo borre del almacenamiento después (D5).
   */
  borrarFoto(productoId: string, fotoId: string, ahora: Date): Promise<{ readonly claveArchivo: string } | 'inexistente' | 'sin-fotos'>;
}
