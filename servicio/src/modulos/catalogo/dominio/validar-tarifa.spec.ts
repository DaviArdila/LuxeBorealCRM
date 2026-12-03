import { describe, expect, it } from 'vitest';
import { ordenarTarifas, type TarifaAdmin } from './tarifa-admin.js';
import { validarTarifa, type DatosTarifa, type LugarVerificado } from './validar-tarifa.js';

const LUGAR_OK: LugarVerificado = { departamentoExiste: true, ciudadEsDelDepartamento: true };

const BASE: DatosTarifa = {
  departamentoId: '05',
  ciudadId: '05001',
  pesoMinG: 0,
  pesoMaxG: 5000,
  rangoMinCop: 12000,
  rangoMaxCop: 18000,
  diasMin: 2,
  diasMax: 4,
  contraentregaDisponible: true,
};

describe('validarTarifa (CAT23)', () => {
  it('CAT23 — Una tarifa válida no produce errores', () => {
    expect(validarTarifa(BASE, [], LUGAR_OK)).toEqual({ valido: true });
  });

  it('CAT23 — Cada rango invertido se informa en su campo', () => {
    const resultado = validarTarifa({ ...BASE, pesoMinG: 5000, pesoMaxG: 1000, rangoMinCop: 20000, rangoMaxCop: 10000, diasMin: 6, diasMax: 3 }, [], LUGAR_OK);

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores.map((e) => e.campo)).toEqual(['pesoMaxG', 'rangoMaxCop', 'diasMax']);
    expect(resultado.errores.every((e) => e.problema.length > 0)).toBe(true);
  });

  it('CAT23 — Franjas contiguas del mismo destino conviven', () => {
    const nacional: DatosTarifa = { ...BASE, departamentoId: null, ciudadId: null };

    expect(validarTarifa({ ...nacional, pesoMinG: 5001, pesoMaxG: null }, [{ min: 0, max: 5000 }], LUGAR_OK)).toEqual({ valido: true });
  });

  it('CAT23 — Una franja que se solapa con otra del mismo destino es un error', () => {
    const atlantico: DatosTarifa = { ...BASE, departamentoId: '08', ciudadId: null, pesoMinG: 4000, pesoMaxG: 8000 };

    const resultado = validarTarifa(atlantico, [{ min: 0, max: 5000 }], LUGAR_OK);

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores).toEqual([{ campo: 'pesoMinG', problema: expect.stringContaining('solapa') as string }]);
  });

  it('CAT23 — Una ciudad de otro departamento es un error', () => {
    const resultado = validarTarifa({ ...BASE, ciudadId: '76001' }, [], { departamentoExiste: true, ciudadEsDelDepartamento: false });

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores.map((e) => e.campo)).toEqual(['ciudadId']);
  });

  it('CAT23 — Los extremos incluidos y el máximo vacío como infinito cuentan como solape', () => {
    expect(validarTarifa({ ...BASE, pesoMinG: 5000, pesoMaxG: 6000 }, [{ min: 0, max: 5000 }], LUGAR_OK).valido).toBe(false);
    expect(validarTarifa({ ...BASE, pesoMinG: 9000, pesoMaxG: null }, [{ min: 1000, max: null }], LUGAR_OK).valido).toBe(false);
  });

  it('CAT23 — Una ciudad sin departamento es un error en el departamento', () => {
    const resultado = validarTarifa({ ...BASE, departamentoId: null }, [], { departamentoExiste: false, ciudadEsDelDepartamento: false });

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores.map((e) => e.campo)).toEqual(['departamentoId']);
  });
});

function tarifa(id: string, departamento: string | null, ciudad: string | null, pesoMinG = 0): TarifaAdmin {
  return {
    id,
    departamento: departamento === null ? null : { id: departamento, nombre: departamento },
    ciudad: ciudad === null ? null : { id: ciudad, nombre: ciudad },
    pesoMinG,
    pesoMaxG: null,
    rangoMinCop: 1,
    rangoMaxCop: 2,
    diasMin: 1,
    diasMax: 2,
    contraentregaDisponible: true,
  };
}

describe('ordenarTarifas (CAT24)', () => {
  it('CAT24 — La lista sale en orden de especificidad', () => {
    const orden = ordenarTarifas([tarifa('c', 'Valle del Cauca', null), tarifa('b', 'Antioquia', 'Medellín'), tarifa('a', null, null)]);

    expect(orden.map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('CAT24 — Dentro de un departamento va primero el entero, luego sus ciudades y al final el peso mínimo', () => {
    const orden = ordenarTarifas([tarifa('e', 'Antioquia', 'Medellín', 5001), tarifa('d', 'Antioquia', 'Medellín', 0), tarifa('c', 'Antioquia', 'Bello'), tarifa('b', 'Antioquia', null, 5001), tarifa('a', 'Antioquia', null)]);

    expect(orden.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
