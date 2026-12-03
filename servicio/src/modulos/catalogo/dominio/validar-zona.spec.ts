import { describe, expect, it } from 'vitest';
import { validarZona } from './validar-zona.js';

const BIEN = { departamentoExiste: true, ciudadEsDelDepartamento: true } as const;

describe('validarZona (CAT25)', () => {
  it('CAT25 — Excluir un departamento entero', () => {
    expect(validarZona({ departamentoId: '27', ciudadId: null }, BIEN)).toEqual({ valido: true, valor: { departamentoId: '27', ciudadId: null, motivo: null } });
  });

  it('CAT25 — Un motivo de más de 120 caracteres es un error en el motivo', () => {
    const resultado = validarZona({ departamentoId: '27', ciudadId: null, motivo: 'x'.repeat(121) }, BIEN);

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores.map((e) => e.campo)).toEqual(['motivo']);
  });

  it('CAT25 — Una ciudad de otro departamento y un departamento inexistente son errores de su campo', () => {
    const otraCiudad = validarZona({ departamentoId: '05', ciudadId: '76001' }, { departamentoExiste: true, ciudadEsDelDepartamento: false });
    const sinDepartamento = validarZona({ departamentoId: '99', ciudadId: null }, { departamentoExiste: false, ciudadEsDelDepartamento: true });

    expect(otraCiudad).toMatchObject({ valido: false, errores: [{ campo: 'ciudadId' }] });
    expect(sinDepartamento).toMatchObject({ valido: false, errores: [{ campo: 'departamentoId' }] });
  });
});
