import { inject, Injectable, signal } from '@angular/core';
import { Api } from '../../../api/api';
import { crearProducto } from '../../../api/fn/productos/crear-producto';
import { editarProducto } from '../../../api/fn/productos/editar-producto';
import { listarProductos } from '../../../api/fn/productos/listar-productos';
import { obtenerProducto } from '../../../api/fn/productos/obtener-producto';
import type { RespuestaDe } from '../../../nucleo/tipos';

export type PaginaDeProductos = RespuestaDe<typeof listarProductos>;
export type ResumenDeProducto = PaginaDeProductos['productos'][number];
export type ProductoConFotos = RespuestaDe<typeof obtenerProducto>;
export type FotoDeProducto = ProductoConFotos['fotos'][number];
export type DatosNuevoProducto = Parameters<typeof crearProducto>[2]['body'];
export type CambiosDeProducto = Parameters<typeof editarProducto>[2]['body'];

/** Filtros del listado: el servidor busca y filtra (CAT22); la pantalla solo los manda. */
export interface FiltrosDeProductos {
  readonly buscar: string;
  readonly activo: '' | 'true' | 'false';
  readonly pagina: number;
}

export const TAMANO_DE_PAGINA = 25;

/** Estado de la pantalla «Productos» (D11): lo que dijo el servidor, sin store global. */
@Injectable()
export class ProductosServicio {
  private readonly api = inject(Api);
  private lectura = 0;
  readonly productos = signal<readonly ResumenDeProducto[]>([]);
  readonly total = signal(0);

  /** Lee la página pedida; si llegan dos lecturas juntas, solo la última deja su resultado. */
  async cargar(filtros: FiltrosDeProductos): Promise<void> {
    const numero = ++this.lectura;
    const pagina = await this.api.invoke(listarProductos, {
      pagina: filtros.pagina,
      tamano: TAMANO_DE_PAGINA,
      ...(filtros.buscar.trim() === '' ? {} : { buscar: filtros.buscar.trim() }),
      ...(filtros.activo === '' ? {} : { activo: filtros.activo }),
    });
    if (numero !== this.lectura) return;
    this.productos.set(pagina.productos);
    this.total.set(pagina.total);
  }

  obtener(id: string): Promise<ProductoConFotos> {
    return this.api.invoke(obtenerProducto, { id });
  }

  crear(body: DatosNuevoProducto): Promise<unknown> {
    return this.api.invoke(crearProducto, { body });
  }

  editar(id: string, body: CambiosDeProducto): Promise<unknown> {
    return this.api.invoke(editarProducto, { id, body });
  }
}
