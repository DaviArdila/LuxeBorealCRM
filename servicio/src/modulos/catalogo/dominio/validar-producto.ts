/**
 * Validación única de un producto (CAT15, design.md D2): la usan la creación, la edición y el importador mientras exista.
 * Pura: recibe los campos ya tipados y devuelve el valor normalizado o los errores por campo. El motivo nombra la regla
 * rota y nunca copia el texto recibido (R14).
 */

/** Límites de las listas interactivas de WhatsApp (IMP3), portados sin cambio del prototipo. */
export const MAX_NOMBRE = 24;
export const MAX_DESCRIPCION_CORTA = 72;

const FORMA_SKU = /^SKU-[A-Z0-9-]+$/;

export interface DatosProducto {
  readonly sku: string;
  readonly nombre: string;
  readonly descripcionCorta: string;
  readonly descripcionLarga: string;
  readonly precioCop: number;
  readonly pesoGramos?: number | null;
  readonly largoMm?: number | null;
  readonly anchoMm?: number | null;
  readonly altoMm?: number | null;
}

/** Producto ya validado: SKU en mayúsculas, textos recortados y medidas ausentes en `null`. */
export interface ProductoNormalizado {
  readonly sku: string;
  readonly nombre: string;
  readonly descripcionCorta: string;
  readonly descripcionLarga: string;
  readonly precioCop: number;
  readonly pesoGramos: number | null;
  readonly largoMm: number | null;
  readonly anchoMm: number | null;
  readonly altoMm: number | null;
}

export type CampoProducto = keyof ProductoNormalizado;

export interface ErrorProducto {
  readonly campo: CampoProducto;
  readonly problema: string;
}

export type ResultadoValidacionProducto =
  | { readonly valido: true; readonly valor: ProductoNormalizado }
  | { readonly valido: false; readonly errores: readonly ErrorProducto[] };

function errorDeMedida(campo: CampoProducto, valor: number | null): ErrorProducto | null {
  if (valor === null || (Number.isInteger(valor) && valor >= 0)) return null;
  return { campo, problema: 'debe ser un entero mayor o igual que 0' };
}

/** Valida los campos de un producto con las reglas de CAT15 y devuelve todos los errores a la vez, en el orden de los campos. */
export function validarProducto(datos: DatosProducto): ResultadoValidacionProducto {
  const errores: ErrorProducto[] = [];

  const sku = datos.sku.trim().toUpperCase();
  if (sku === '') {
    errores.push({ campo: 'sku', problema: 'el SKU está vacío' });
  } else if (!FORMA_SKU.test(sku)) {
    errores.push({ campo: 'sku', problema: 'debe tener la forma SKU-XXXX (letras, números y guiones)' });
  }

  const nombre = datos.nombre.trim();
  if (nombre === '') {
    errores.push({ campo: 'nombre', problema: 'el nombre está vacío' });
  } else if (nombre.length > MAX_NOMBRE) {
    errores.push({ campo: 'nombre', problema: `${String(nombre.length)} caracteres, máximo ${String(MAX_NOMBRE)}` });
  }

  const descripcionCorta = datos.descripcionCorta.trim();
  if (descripcionCorta === '') {
    errores.push({ campo: 'descripcionCorta', problema: 'la descripción corta está vacía' });
  } else if (descripcionCorta.length > MAX_DESCRIPCION_CORTA) {
    errores.push({
      campo: 'descripcionCorta',
      problema: `${String(descripcionCorta.length)} caracteres, máximo ${String(MAX_DESCRIPCION_CORTA)}`,
    });
  }

  const descripcionLarga = datos.descripcionLarga.trim();
  if (descripcionLarga === '') {
    errores.push({ campo: 'descripcionLarga', problema: 'la descripción larga está vacía' });
  }

  if (!Number.isInteger(datos.precioCop) || datos.precioCop <= 0) {
    errores.push({ campo: 'precioCop', problema: 'debe ser un entero en pesos mayor que 0' });
  }

  const pesoGramos = datos.pesoGramos ?? null;
  const largoMm = datos.largoMm ?? null;
  const anchoMm = datos.anchoMm ?? null;
  const altoMm = datos.altoMm ?? null;
  for (const error of [
    errorDeMedida('pesoGramos', pesoGramos),
    errorDeMedida('largoMm', largoMm),
    errorDeMedida('anchoMm', anchoMm),
    errorDeMedida('altoMm', altoMm),
  ]) {
    if (error !== null) errores.push(error);
  }

  if (errores.length > 0) return { valido: false, errores };
  return {
    valido: true,
    valor: { sku, nombre, descripcionCorta, descripcionLarga, precioCop: datos.precioCop, pesoGramos, largoMm, anchoMm, altoMm },
  };
}
