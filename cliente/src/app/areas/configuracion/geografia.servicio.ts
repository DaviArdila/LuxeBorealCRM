import { inject, Injectable } from '@angular/core';
import { Api } from '../../api/api';
import { listarCiudadesDeDepartamento } from '../../api/fn/geografia/listar-ciudades-de-departamento';
import { listarDepartamentos } from '../../api/fn/geografia/listar-departamentos';
import type { RespuestaDe } from '../../nucleo/tipos';

export type Departamento = RespuestaDe<typeof listarDepartamentos>[number];
export type Ciudad = RespuestaDe<typeof listarCiudadesDeDepartamento>[number];

/**
 * Los lugares que alimentan los selectores de «Tarifas» y «Cobertura» (GEO1, D4): el cliente elige por código DANE y
 * nunca escribe un nombre. El servidor ya ordena las listas; aquí no se reordenan.
 */
@Injectable()
export class GeografiaServicio {
  private readonly api = inject(Api);

  departamentos(): Promise<readonly Departamento[]> {
    return this.api.invoke(listarDepartamentos);
  }

  ciudades(departamentoId: string): Promise<readonly Ciudad[]> {
    return this.api.invoke(listarCiudadesDeDepartamento, { id: departamentoId });
  }
}
