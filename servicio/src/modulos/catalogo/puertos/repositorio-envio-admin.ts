import type { TarifaAdmin, ZonaAdmin } from '../dominio/tarifa-admin.js';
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

/** Datos de una zona sin cobertura: un departamento entero (`ciudadId` nulo) o una de sus ciudades. */
export interface DatosZona {
  readonly departamentoId: string;
  readonly ciudadId: string | null;
  readonly motivo: string | null;
}

/** Escritura de `tarifa_estimada` y `zona_sin_cobertura` desde el back office (CAT24, CAT25). Los repositorios del bot (`RepositorioEnvio`) solo leen. */
export interface RepositorioEnvioAdmin {
  /** En el orden de CAT24. */
  listarTarifas(): Promise<readonly TarifaAdmin[]>;
  crearTarifa(datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa>;
  /** Reemplaza todos los campos; las franjas de su propio destino se leen sin contarla a ella (CAT24). */
  reemplazarTarifa(id: string, datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa>;
  /** `false` si no existía. */
  borrarTarifa(id: string): Promise<boolean>;

  /** Ordenadas por departamento y ciudad (CAT25). */
  listarZonas(): Promise<readonly ZonaAdmin[]>;
  /** `'duplicada'` si el departamento y la ciudad (o su ausencia) ya están excluidos: la restricción única de la base decide, también entre dos altas simultáneas. */
  agregarZona(datos: DatosZona, ahora: Date): Promise<ZonaAdmin | 'duplicada'>;
  /** `false` si no existía. */
  quitarZona(id: string): Promise<boolean>;
}
