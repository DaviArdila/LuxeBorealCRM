import { inject, Injectable, signal } from '@angular/core';
import { Api } from '../../../api/api';
import { agregarZonaSinCobertura } from '../../../api/fn/cobertura/agregar-zona-sin-cobertura';
import { listarCobertura } from '../../../api/fn/cobertura/listar-cobertura';
import { quitarZonaSinCobertura } from '../../../api/fn/cobertura/quitar-zona-sin-cobertura';
import type { RespuestaDe } from '../../../nucleo/tipos';

export type Zona = RespuestaDe<typeof listarCobertura>[number];
export type CuerpoDeZona = Parameters<typeof agregarZonaSinCobertura>[2]['body'];

/** Estado de la pantalla «Cobertura» (D11): la lista tal como la ordena el servidor (CAT25), sin store global. */
@Injectable()
export class CoberturaServicio {
  private readonly api = inject(Api);
  readonly zonas = signal<readonly Zona[]>([]);

  async cargar(): Promise<void> {
    this.zonas.set(await this.api.invoke(listarCobertura));
  }

  agregar(body: CuerpoDeZona): Promise<unknown> {
    return this.api.invoke(agregarZonaSinCobertura, { body });
  }

  quitar(id: string): Promise<unknown> {
    return this.api.invoke(quitarZonaSinCobertura, { id });
  }
}
