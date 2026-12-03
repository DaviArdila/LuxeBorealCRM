import type { TarifaAdmin } from '../dominio/tarifa-admin.js';
import type { DatosTarifa, ErrorTarifa, FranjaPeso } from '../dominio/validar-tarifa.js';

/** Token de inyección del puerto {@link RepositorioEnvioAdmin} (Fase 13b). */
export const REPOSITORIO_ENVIO_ADMIN = Symbol('REPOSITORIO_ENVIO_ADMIN');

/**
 * Valida una tarifa contra las franjas que ya tiene su destino. El repositorio lo llama dentro de la transacción, ya con
 * el cerrojo del destino tomado (D2), así que dos escrituras del mismo destino se validan una después de la otra.
 */
export type ValidadorTarifa = (franjasDelDestino: readonly FranjaPeso[]) => readonly ErrorTarifa[];

export type ResultadoEscrituraTarifa =
  | { readonly ok: true; readonly tarifa: TarifaAdmin }
  | { readonly ok: false; readonly razon: 'inexistente' }
  | { readonly ok: false; readonly razon: 'invalida'; readonly errores: readonly ErrorTarifa[] };

/** Escritura de `tarifa_estimada` desde el back office (CAT24). Los repositorios del bot (`RepositorioEnvio`) solo leen. */
export interface RepositorioEnvioAdmin {
  /** En el orden de CAT24. */
  listarTarifas(): Promise<readonly TarifaAdmin[]>;
  crearTarifa(datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa>;
  /** Reemplaza todos los campos; las franjas de su propio destino se leen sin contarla a ella (CAT24). */
  reemplazarTarifa(id: string, datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa>;
  /** `false` si no existía. */
  borrarTarifa(id: string): Promise<boolean>;
}
