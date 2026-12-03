import { inject, Injectable } from '@angular/core';
import { Api } from '../../../api/api';
import { borrarFoto } from '../../../api/fn/fotos/borrar-foto';
import { editarFoto } from '../../../api/fn/fotos/editar-foto';
import { ordenarFotos } from '../../../api/fn/fotos/ordenar-fotos';
import { subirFoto } from '../../../api/fn/fotos/subir-foto';
import { obtenerProducto } from '../../../api/fn/productos/obtener-producto';
import type { FotoDeProducto } from './productos.servicio';

/** Ángulos del catálogo del bot (08b); «sin ángulo» se manda como `null`. */
export const ANGULOS = [
  { valor: 'frente', etiqueta: 'Frente' },
  { valor: 'lateral_izquierdo', etiqueta: 'Lateral izquierdo' },
  { valor: 'lateral_derecho', etiqueta: 'Lateral derecho' },
  { valor: 'detalle', etiqueta: 'Detalle' },
  { valor: 'uso', etiqueta: 'En uso' },
] as const;

export type Angulo = (typeof ANGULOS)[number]['valor'];

/** Llamadas de la galería de fotos (CAT19, CAT20): el servidor decide la portada, el orden y los límites. */
@Injectable({ providedIn: 'root' })
export class FotosServicio {
  private readonly api = inject(Api);

  subir(id: string, archivo: File): Promise<FotoDeProducto> {
    return this.api.invoke(subirFoto, { id, body: { archivo } });
  }

  async marcarPortada(id: string, fotoId: string): Promise<readonly FotoDeProducto[]> {
    return (await this.api.invoke(editarFoto, { id, fotoId, body: { esPortada: true } })).fotos;
  }

  async cambiarAngulo(id: string, fotoId: string, angulo: Angulo | null): Promise<readonly FotoDeProducto[]> {
    return (await this.api.invoke(editarFoto, { id, fotoId, body: { angulo } })).fotos;
  }

  async ordenar(id: string, ids: readonly string[]): Promise<readonly FotoDeProducto[]> {
    return (await this.api.invoke(ordenarFotos, { id, body: { ids: [...ids] } })).fotos;
  }

  async borrar(id: string, fotoId: string): Promise<void> {
    await this.api.invoke(borrarFoto, { id, fotoId });
  }

  /** Las fotos tal como las guarda el servidor (tras borrar, la portada puede haber pasado a otra). */
  async leer(id: string): Promise<readonly FotoDeProducto[]> {
    return (await this.api.invoke(obtenerProducto, { id })).fotos;
  }
}
