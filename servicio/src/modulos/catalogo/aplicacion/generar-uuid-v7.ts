import { randomBytes } from 'node:crypto';

/**
 * UUID v7 (ADR-0007) con la hora que recibe, para conocer el id de una foto antes de subir su objeto (D5). La hora sale del
 * `Clock` inyectado y nunca de `Date.now()`: 48 bits de milisegundos, versión 7, variante RFC 9562 y 74 bits al azar.
 */
export function generarUuidV7(ahoraMs: number): string {
  const bytes = randomBytes(16);
  bytes.writeUIntBE(ahoraMs, 0, 6);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
