/**
 * Validación única de una tarifa de envío (CAT23, design.md D1): la usa el caso de uso `AdministrarTarifas` y, mientras
 * exista, el importador (que reutiliza `seSolapan`). Pura: recibe la tarifa tipada, las franjas ya guardadas para su
 * mismo destino (sin la propia al editar) y lo que el caso de uso comprobó contra la geografía. El motivo nombra la regla
 * rota y nunca copia un valor recibido (R14).
 */

export interface FranjaPeso {
  readonly min: number;
  readonly max: number | null;
}

/** Extremos incluidos y un máximo vacío como infinito (CAT23). */
export function seSolapan(a: FranjaPeso, b: FranjaPeso): boolean {
  const maxA = a.max ?? Infinity;
  const maxB = b.max ?? Infinity;
  return a.min <= maxB && b.min <= maxA;
}

export interface DatosTarifa {
  readonly departamentoId: string | null;
  readonly ciudadId: string | null;
  readonly pesoMinG: number;
  readonly pesoMaxG: number | null;
  readonly rangoMinCop: number;
  readonly rangoMaxCop: number;
  readonly diasMin: number;
  readonly diasMax: number;
  readonly contraentregaDisponible: boolean;
}

export type CampoTarifa = keyof DatosTarifa;

export interface ErrorTarifa {
  readonly campo: CampoTarifa;
  readonly problema: string;
}

/** Lo que el caso de uso averiguó con `REPOSITORIO_GEOGRAFIA`; el dominio no conoce la geografía. */
export interface LugarVerificado {
  readonly departamentoExiste: boolean;
  readonly ciudadEsDelDepartamento: boolean;
}

export type ResultadoValidacionTarifa = { readonly valido: true } | { readonly valido: false; readonly errores: readonly ErrorTarifa[] };

const esEnteroNoNegativo = (valor: number): boolean => Number.isInteger(valor) && valor >= 0;

/** Devuelve todos los errores a la vez, en el orden de los campos. */
export function validarTarifa(datos: DatosTarifa, franjasDelDestino: readonly FranjaPeso[], lugar: LugarVerificado): ResultadoValidacionTarifa {
  const errores: ErrorTarifa[] = [];

  if (datos.departamentoId === null && datos.ciudadId !== null) {
    errores.push({ campo: 'departamentoId', problema: 'una ciudad necesita su departamento' });
  } else if (datos.departamentoId !== null && !lugar.departamentoExiste) {
    errores.push({ campo: 'departamentoId', problema: 'el departamento no existe' });
  } else if (datos.ciudadId !== null && !lugar.ciudadEsDelDepartamento) {
    errores.push({ campo: 'ciudadId', problema: 'la ciudad no existe o no pertenece al departamento' });
  }

  let pesoValido = true;
  if (!esEnteroNoNegativo(datos.pesoMinG)) {
    errores.push({ campo: 'pesoMinG', problema: 'debe ser un entero mayor o igual que 0' });
    pesoValido = false;
  }
  if (datos.pesoMaxG !== null && (!Number.isInteger(datos.pesoMaxG) || datos.pesoMaxG < datos.pesoMinG)) {
    errores.push({ campo: 'pesoMaxG', problema: 'debe ser un entero mayor o igual que el peso mínimo, o quedar vacío' });
    pesoValido = false;
  }

  const montoValido = (valor: number): boolean => Number.isInteger(valor) && valor > 0;
  const montosValidos = montoValido(datos.rangoMinCop) && montoValido(datos.rangoMaxCop);
  if (!montoValido(datos.rangoMinCop)) errores.push({ campo: 'rangoMinCop', problema: 'debe ser un entero en pesos mayor que 0' });
  if (!montoValido(datos.rangoMaxCop)) errores.push({ campo: 'rangoMaxCop', problema: 'debe ser un entero en pesos mayor que 0' });
  else if (montosValidos && datos.rangoMinCop > datos.rangoMaxCop) {
    errores.push({ campo: 'rangoMaxCop', problema: 'debe ser mayor o igual que el rango mínimo' });
  }

  if (!esEnteroNoNegativo(datos.diasMin)) errores.push({ campo: 'diasMin', problema: 'debe ser un entero mayor o igual que 0' });
  if (!esEnteroNoNegativo(datos.diasMax)) errores.push({ campo: 'diasMax', problema: 'debe ser un entero mayor o igual que 0' });
  else if (esEnteroNoNegativo(datos.diasMin) && datos.diasMin > datos.diasMax) {
    errores.push({ campo: 'diasMax', problema: 'debe ser mayor o igual que los días mínimos' });
  }

  if (pesoValido) {
    const propia: FranjaPeso = { min: datos.pesoMinG, max: datos.pesoMaxG };
    if (franjasDelDestino.some((otra) => seSolapan(otra, propia))) {
      errores.push({ campo: 'pesoMinG', problema: 'la franja de peso se solapa con otra franja de ese destino' });
    }
  }

  return errores.length === 0 ? { valido: true } : { valido: false, errores };
}
