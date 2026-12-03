import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validarProducto } from '../src/modulos/catalogo/dominio/validar-producto.js';
import { validarTarifa } from '../src/modulos/catalogo/dominio/validar-tarifa.js';
import { descargarFoto, ESQUEMA_ARCHIVO_EJEMPLO, TOPE_FOTO_BYTES } from './catalogo-ejemplo.js';

// CAT27 (T5): el archivo de ejemplo del repositorio y la descarga de fotos; el comando entero se prueba contra Postgres.

const RAIZ = path.resolve(import.meta.dirname, '..');
const ejemplo = ESQUEMA_ARCHIVO_EJEMPLO.parse(JSON.parse(readFileSync(path.join(RAIZ, 'datos-desarrollo/catalogo/ejemplo.json'), 'utf8')));
const divipola = JSON.parse(readFileSync(path.join(RAIZ, 'prisma/datos/divipola.json'), 'utf8')) as readonly {
  readonly cod_dpto: string;
  readonly cod_mpio: string;
}[];
const departamentos = new Set(divipola.map((fila) => fila.cod_dpto));
const ciudades = new Map(divipola.map((fila) => [fila.cod_mpio, fila.cod_dpto]));

function respuesta(cuerpo: Uint8Array, init: ResponseInit = {}): Response {
  return new Response(cuerpo as BodyInit, init);
}

describe('scripts/catalogo-ejemplo (CAT27)', () => {
  it('CAT27 — El archivo de ejemplo trae productos, tarifas y zonas válidos por código DANE', () => {
    expect(ejemplo.productos.length).toBeGreaterThan(0);
    for (const producto of ejemplo.productos) {
      const { fotos, activo, ...datos } = producto;
      expect(validarProducto(datos).valido, producto.sku).toBe(true);
      if (activo) expect(fotos.length, producto.sku).toBeGreaterThan(0);
    }
    for (const lugar of [...ejemplo.tarifas, ...ejemplo.zonas]) {
      if (lugar.departamentoId !== null) expect(departamentos.has(lugar.departamentoId), lugar.lugar).toBe(true);
      if (lugar.ciudadId !== null) expect(ciudades.get(lugar.ciudadId), lugar.lugar).toBe(lugar.departamentoId);
    }
    expect(ejemplo.tarifas.some((tarifa) => tarifa.departamentoId === null)).toBe(true);
  });

  it('CAT27 — Las tarifas del archivo no se solapan entre sí', () => {
    const porDestino = new Map<string, typeof ejemplo.tarifas>();
    for (const tarifa of ejemplo.tarifas) {
      const destino = `${tarifa.departamentoId ?? ''}/${tarifa.ciudadId ?? ''}`;
      porDestino.set(destino, [...(porDestino.get(destino) ?? []), tarifa]);
    }
    for (const [destino, tarifas] of porDestino) {
      tarifas.forEach((tarifa, indice) => {
        const { lugar, ...datos } = tarifa;
        const franjas = tarifas.filter((_, otra) => otra !== indice).map((otra) => ({ min: otra.pesoMinG, max: otra.pesoMaxG }));
        const lugarValido = { departamentoExiste: true, ciudadEsDelDepartamento: true };
        expect(validarTarifa(datos, franjas, lugarValido).valido, `${destino} ${lugar ?? ''}`).toBe(true);
      });
    }
  });

  it('CAT27 — Una foto con respuesta de error no se descarga', async () => {
    await expect(descargarFoto('http://x/foto.jpg', () => Promise.resolve(respuesta(new Uint8Array(), { status: 404 })))).rejects.toThrow('404');
  });

  it('CAT27 — Una foto que declara más de 10 MB no se descarga', async () => {
    const grande = respuesta(new Uint8Array(4), { headers: { 'content-length': String(TOPE_FOTO_BYTES + 1) } });
    await expect(descargarFoto('http://x/foto.jpg', () => Promise.resolve(grande))).rejects.toThrow('10 MB');
  });

  it('CAT27 — Una foto que pasa de 10 MB mientras llega se corta', async () => {
    const enorme = respuesta(new Uint8Array(TOPE_FOTO_BYTES + 1));
    await expect(descargarFoto('http://x/foto.jpg', () => Promise.resolve(enorme))).rejects.toThrow('10 MB');
  });

  it('CAT27 — Una foto dentro del tope llega completa', async () => {
    const foto = await descargarFoto('http://x/foto.jpg', () => Promise.resolve(respuesta(new Uint8Array([1, 2, 3]))));
    expect([...foto]).toEqual([1, 2, 3]);
  });
});
