/**
 * Validación de una zona sin cobertura (CAT25): un departamento entero o una ciudad de ese departamento, con un motivo
 * opcional de hasta 120 caracteres. Pura, como `validarTarifa`: la geografía llega ya comprobada. El motivo del error nombra
 * la regla y nunca copia lo recibido (R14).
 */

export const MAX_MOTIVO_ZONA = 120;

export interface DatosZonaEntrada {
  readonly departamentoId: string;
  readonly ciudadId: string | null;
  readonly motivo?: string | null;
}

export interface ZonaNormalizada {
  readonly departamentoId: string;
  readonly ciudadId: string | null;
  readonly motivo: string | null;
}

export interface ErrorZona {
  readonly campo: 'departamentoId' | 'ciudadId' | 'motivo';
  readonly problema: string;
}

export interface LugarDeZonaVerificado {
  readonly departamentoExiste: boolean;
  readonly ciudadEsDelDepartamento: boolean;
}

export type ResultadoValidacionZona =
  | { readonly valido: true; readonly valor: ZonaNormalizada }
  | { readonly valido: false; readonly errores: readonly ErrorZona[] };

/** Un motivo vacío o de solo espacios se guarda como ausente. */
export function validarZona(datos: DatosZonaEntrada, lugar: LugarDeZonaVerificado): ResultadoValidacionZona {
  const errores: ErrorZona[] = [];
  if (!lugar.departamentoExiste) errores.push({ campo: 'departamentoId', problema: 'el departamento no existe' });
  else if (datos.ciudadId !== null && !lugar.ciudadEsDelDepartamento) {
    errores.push({ campo: 'ciudadId', problema: 'la ciudad no existe o no pertenece al departamento' });
  }

  const motivo = (datos.motivo ?? '').trim();
  if (motivo.length > MAX_MOTIVO_ZONA) errores.push({ campo: 'motivo', problema: `debe tener como máximo ${String(MAX_MOTIVO_ZONA)} caracteres` });

  if (errores.length > 0) return { valido: false, errores };
  return { valido: true, valor: { departamentoId: datos.departamentoId, ciudadId: datos.ciudadId, motivo: motivo === '' ? null : motivo } };
}
