import { describe, expect, it } from 'vitest';
import { validarProducto, type DatosProducto } from './validar-producto.js';

const BASE: DatosProducto = {
  sku: 'sku-0101',
  nombre: 'Gorra Boreal',
  descripcionCorta: 'Gorra de lana',
  descripcionLarga: 'Gorra de lana merino para el frío.',
  precioCop: 45000,
};

describe('validarProducto (CAT15)', () => {
  it('CAT15 — Un producto válido no produce errores', () => {
    const resultado = validarProducto(BASE);

    expect(resultado.valido).toBe(true);
    if (!resultado.valido) return;
    expect(resultado.valor.sku).toBe('SKU-0101');
    expect(resultado.valor).toMatchObject({ pesoGramos: null, largoMm: null, anchoMm: null, altoMm: null });
  });

  it('CAT15 — Cada campo inválido se informa con su motivo', () => {
    const resultado = validarProducto({ ...BASE, sku: 'abc', nombre: 'x'.repeat(30), precioCop: 0, pesoGramos: -5 });

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    expect(resultado.errores.map((e) => e.campo)).toEqual(['sku', 'nombre', 'precioCop', 'pesoGramos']);
    expect(resultado.errores.every((e) => e.problema.length > 0)).toBe(true);
  });

  it('CAT15 — Un error nunca repite el texto recibido (R14)', () => {
    const largo = 'Nombre larguísimo que no cabe '.repeat(2);
    const resultado = validarProducto({ ...BASE, sku: 'secreto', nombre: largo });

    expect(resultado.valido).toBe(false);
    if (resultado.valido) return;
    for (const error of resultado.errores) {
      expect(error.problema).not.toContain('secreto');
      expect(error.problema).not.toContain('larguísimo');
    }
  });

  it('CAT15 — Los textos vacíos y el precio no entero se rechazan, y los topes exactos se aceptan', () => {
    const vacio = validarProducto({ ...BASE, nombre: '  ', descripcionCorta: '', descripcionLarga: ' ', precioCop: 10.5 });
    expect(vacio.valido ? [] : vacio.errores.map((e) => e.campo)).toEqual([
      'nombre',
      'descripcionCorta',
      'descripcionLarga',
      'precioCop',
    ]);

    const enElTope = validarProducto({ ...BASE, nombre: 'n'.repeat(24), descripcionCorta: 'd'.repeat(72), pesoGramos: 0, largoMm: 10 });
    expect(enElTope.valido).toBe(true);
    const pasado = validarProducto({ ...BASE, nombre: 'n'.repeat(25), descripcionCorta: 'd'.repeat(73) });
    expect(pasado.valido ? [] : pasado.errores.map((e) => e.campo)).toEqual(['nombre', 'descripcionCorta']);
  });

  it('CAT15 — Los textos se guardan sin espacios sobrantes y las medidas ausentes quedan en null', () => {
    const resultado = validarProducto({ ...BASE, nombre: '  Gorra  ', largoMm: undefined, anchoMm: null, altoMm: 12 });

    expect(resultado.valido).toBe(true);
    if (!resultado.valido) return;
    expect(resultado.valor).toMatchObject({ nombre: 'Gorra', largoMm: null, anchoMm: null, altoMm: 12 });
  });
});
