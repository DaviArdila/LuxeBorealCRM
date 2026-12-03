import { inject, Injectable, signal } from '@angular/core';
import { Api } from '../../../api/api';
import { borrarTarifa } from '../../../api/fn/tarifas/borrar-tarifa';
import { crearTarifa } from '../../../api/fn/tarifas/crear-tarifa';
import { listarTarifas } from '../../../api/fn/tarifas/listar-tarifas';
import { reemplazarTarifa } from '../../../api/fn/tarifas/reemplazar-tarifa';
import type { RespuestaDe } from '../../../nucleo/tipos';

export type Tarifa = RespuestaDe<typeof listarTarifas>[number];
export type CuerpoDeTarifa = Parameters<typeof crearTarifa>[2]['body'];

/** Estado de la pantalla «Tarifas» (D11): la lista tal como la ordena el servidor (CAT24), sin store global. */
@Injectable()
export class TarifasServicio {
  private readonly api = inject(Api);
  readonly tarifas = signal<readonly Tarifa[]>([]);

  async cargar(): Promise<void> {
    this.tarifas.set(await this.api.invoke(listarTarifas));
  }

  crear(body: CuerpoDeTarifa): Promise<unknown> {
    return this.api.invoke(crearTarifa, { body });
  }

  reemplazar(id: string, body: CuerpoDeTarifa): Promise<unknown> {
    return this.api.invoke(reemplazarTarifa, { id, body });
  }

  borrar(id: string): Promise<unknown> {
    return this.api.invoke(borrarTarifa, { id });
  }
}
