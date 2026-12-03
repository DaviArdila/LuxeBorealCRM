import type { Tarifa } from './tarifas.servicio';

/** El destino de una tarifa como lo lee una persona: «Nacional», el departamento o «departamento / ciudad». */
export function nombreDelDestino(tarifa: Pick<Tarifa, 'departamento' | 'ciudad'>): string {
  if (tarifa.departamento === null) return 'Nacional';
  if (tarifa.ciudad === null) return tarifa.departamento.nombre;
  return `${tarifa.departamento.nombre} / ${tarifa.ciudad.nombre}`;
}

function mismoDestino(a: Tarifa, b: Tarifa): boolean {
  return (a.departamento?.id ?? null) === (b.departamento?.id ?? null) && (a.ciudad?.id ?? null) === (b.ciudad?.id ?? null);
}

/**
 * A qué cae el destino de `tarifa` si se borra, con la lista ya cargada y la regla de CAT8 (ciudad, luego departamento
 * entero y luego nacional). Es solo un texto de ayuda: el servidor no depende de él.
 */
export function aQueCae(tarifas: readonly Tarifa[], tarifa: Tarifa): string {
  const quedan = tarifas.filter((otra) => otra.id !== tarifa.id);
  if (tarifa.departamento === null) return 'Los destinos sin tarifa propia en esa franja de peso se cotizarán como sin cobertura.';
  const lugar = tarifa.ciudad?.nombre ?? tarifa.departamento.nombre;
  const conserva = quedan.some((otra) => mismoDestino(otra, tarifa));
  const sujeto = conserva ? `Esta franja de peso de ${lugar}` : lugar;
  const enDepartamento = tarifa.ciudad !== null ? quedan.find((otra) => otra.departamento?.id === tarifa.departamento?.id && otra.ciudad === null) : undefined;
  if (enDepartamento !== undefined) return `${sujeto} pasará a usar la tarifa de ${enDepartamento.departamento!.nombre}.`;
  if (quedan.some((otra) => otra.departamento === null)) return `${sujeto} pasará a usar la tarifa nacional.`;
  return `${sujeto} quedará sin cobertura.`;
}
