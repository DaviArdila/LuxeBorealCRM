import { describe, expect, it } from 'vitest';
import { generarUuidV7 } from './generar-uuid-v7.js';

describe('generarUuidV7', () => {
  it('lleva la hora recibida en sus primeros 48 bits, la versión 7 y la variante RFC 9562', () => {
    const ahora = Date.UTC(2026, 11, 3, 15, 0, 0);

    const id = generarUuidV7(ahora);

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(parseInt(id.replace(/-/g, '').slice(0, 12), 16)).toBe(ahora);
  });

  it('dos ids de la misma hora son distintos', () => {
    expect(generarUuidV7(1)).not.toBe(generarUuidV7(1));
  });
});
