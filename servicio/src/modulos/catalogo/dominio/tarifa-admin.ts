/** Tarifa y zona sin cobertura tal como las lista el back office (CAT24, CAT25), con el nombre de su destino ya resuelto. */

export interface LugarAdmin {
  readonly id: string;
  readonly nombre: string;
}

export interface TarifaAdmin {
  readonly id: string;
  readonly departamento: LugarAdmin | null;
  readonly ciudad: LugarAdmin | null;
  readonly pesoMinG: number;
  readonly pesoMaxG: number | null;
  readonly rangoMinCop: number;
  readonly rangoMaxCop: number;
  readonly diasMin: number;
  readonly diasMax: number;
  readonly contraentregaDisponible: boolean;
}

export interface ZonaAdmin {
  readonly id: string;
  readonly departamento: LugarAdmin;
  readonly ciudad: LugarAdmin | null;
  readonly motivo: string | null;
}

const comparar = (a: string, b: string): number => a.localeCompare(b, 'es');

/** Primero la nacional; luego por departamento, con la del departamento entero antes que las de sus ciudades, y al final por peso mínimo (CAT24). */
export function ordenarTarifas(tarifas: readonly TarifaAdmin[]): readonly TarifaAdmin[] {
  return [...tarifas].sort((a, b) => {
    if ((a.departamento === null) !== (b.departamento === null)) return a.departamento === null ? -1 : 1;
    const porDepartamento = comparar(a.departamento?.nombre ?? '', b.departamento?.nombre ?? '');
    if (porDepartamento !== 0) return porDepartamento;
    if ((a.ciudad === null) !== (b.ciudad === null)) return a.ciudad === null ? -1 : 1;
    const porCiudad = comparar(a.ciudad?.nombre ?? '', b.ciudad?.nombre ?? '');
    if (porCiudad !== 0) return porCiudad;
    return a.pesoMinG - b.pesoMinG || comparar(a.id, b.id);
  });
}

/** Por departamento y luego por ciudad, con el departamento entero primero (CAT25). */
export function ordenarZonas(zonas: readonly ZonaAdmin[]): readonly ZonaAdmin[] {
  return [...zonas].sort((a, b) => {
    const porDepartamento = comparar(a.departamento.nombre, b.departamento.nombre);
    if (porDepartamento !== 0) return porDepartamento;
    if ((a.ciudad === null) !== (b.ciudad === null)) return a.ciudad === null ? -1 : 1;
    return comparar(a.ciudad?.nombre ?? '', b.ciudad?.nombre ?? '') || comparar(a.id, b.id);
  });
}
