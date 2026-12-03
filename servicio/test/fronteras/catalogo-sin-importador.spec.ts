import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const INDEX_CATALOGO = path.join(import.meta.dirname, '../../src/modulos/catalogo/index.ts');

describe('Retiro del importador (D5, fase 13b)', () => {
  it('`catalogo` no exporta `ImportarCatalogo` ni `FUENTE_CATALOGO`', () => {
    const exportaciones = readFileSync(INDEX_CATALOGO, 'utf8')
      .split('\n')
      .filter((linea) => !/^\s*(\/\*|\*|\/\/)/.test(linea))
      .join('\n');

    expect(exportaciones).not.toMatch(/ImportarCatalogo/);
    expect(exportaciones).not.toMatch(/FUENTE_CATALOGO/);
    expect(exportaciones).not.toMatch(/FuenteCatalogo/);
  });
});
