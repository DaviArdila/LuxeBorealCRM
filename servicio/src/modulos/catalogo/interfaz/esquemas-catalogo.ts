import { z } from 'zod';

/**
 * Esquemas de la API de productos y fotos (CAT16-CAT22): cubren solo la **forma** (tipos y topes absurdos con `400`); las
 * reglas de negocio (largos, SKU, precio, ángulos) las decide el dominio y responde `422`. Por eso los campos de texto y de
 * precio de una creación pueden faltar: un producto sin nombre es un `422 producto-invalido` con el error del campo (CAT16).
 */

const id = z.uuid();
const medida = z.number().nullable().optional();

export const esquemaIdProducto = id;
export const esquemaIdFoto = id;

// --- Respuestas -------------------------------------------------------------------------------------------------------

const camposProducto = {
  id,
  sku: z.string(),
  nombre: z.string(),
  descripcionCorta: z.string(),
  descripcionLarga: z.string(),
  precioCop: z.int(),
  activo: z.boolean(),
  pesoGramos: z.int().nullable(),
  largoMm: z.int().nullable(),
  anchoMm: z.int().nullable(),
  altoMm: z.int().nullable(),
  totalFotos: z.int(),
  creado: z.string(),
  /** La versión que el cliente devuelve al editar: si cambió, la edición se rechaza con `producto-modificado` (CAT17). */
  actualizado: z.string(),
};

export const esquemaProducto = z.object(camposProducto);
export type ProductoRespuesta = z.infer<typeof esquemaProducto>;

export const esquemaFoto = z.object({
  id,
  orden: z.int(),
  esPortada: z.boolean(),
  angulo: z.string().nullable(),
  url: z.string(),
});
export type FotoRespuesta = z.infer<typeof esquemaFoto>;

export const esquemaListaFotos = z.object({ fotos: z.array(esquemaFoto) });
export type ListaFotosRespuesta = z.infer<typeof esquemaListaFotos>;

export const esquemaProductoConFotos = z.object({ ...camposProducto, fotos: z.array(esquemaFoto) });
export type ProductoConFotosRespuesta = z.infer<typeof esquemaProductoConFotos>;

export const esquemaProductoListado = z.object({
  id,
  sku: z.string(),
  nombre: z.string(),
  precioCop: z.int(),
  activo: z.boolean(),
  totalFotos: z.int(),
  urlPortada: z.string().nullable(),
  actualizado: z.string(),
});

export const esquemaPaginaProductos = z.object({ productos: z.array(esquemaProductoListado), total: z.int() });
export type PaginaProductosRespuesta = z.infer<typeof esquemaPaginaProductos>;

// --- Entradas ---------------------------------------------------------------------------------------------------------

export const esquemaConsultaProductos = z.object({
  buscar: z.string().max(200).optional(),
  activo: z
    .enum(['true', 'false'])
    .transform((valor) => valor === 'true')
    .optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(25),
});
export type ConsultaProductosQuery = z.infer<typeof esquemaConsultaProductos>;

export const esquemaCrearProducto = z.object({
  sku: z.string().max(200).optional(),
  nombre: z.string().max(1000).optional(),
  descripcionCorta: z.string().max(1000).optional(),
  descripcionLarga: z.string().max(20_000).optional(),
  precioCop: z.number().optional(),
  pesoGramos: medida,
  largoMm: medida,
  anchoMm: medida,
  altoMm: medida,
});
export type CrearProductoCuerpo = z.infer<typeof esquemaCrearProducto>;

/** `strict`: un cuerpo con `sku` (o cualquier campo que no se edita) es un `400` y no cambia nada (CAT17). */
export const esquemaEditarProducto = z
  .object({
    /** La `actualizado` que el cliente leyó (CAT17). */
    actualizado: z.iso.datetime(),
    nombre: z.string().max(1000).optional(),
    descripcionCorta: z.string().max(1000).optional(),
    descripcionLarga: z.string().max(20_000).optional(),
    precioCop: z.number().optional(),
    pesoGramos: medida,
    largoMm: medida,
    anchoMm: medida,
    altoMm: medida,
    activo: z.boolean().optional(),
  })
  .strict();
export type EditarProductoCuerpo = z.infer<typeof esquemaEditarProducto>;

/** El ángulo llega como texto libre: uno desconocido es `422 foto-invalida` y nombra los admitidos (CAT19). */
export const esquemaSubirFoto = z.object({ angulo: z.string().max(100).optional() });
export type SubirFotoCuerpo = z.infer<typeof esquemaSubirFoto>;

export const esquemaEditarFoto = z
  .object({ angulo: z.string().max(100).nullable().optional(), esPortada: z.literal(true).optional() })
  .strict()
  .refine((cuerpo) => cuerpo.angulo !== undefined || cuerpo.esPortada !== undefined, { message: 'Falta angulo o esPortada' });
export type EditarFotoCuerpo = z.infer<typeof esquemaEditarFoto>;

export const esquemaOrdenFotos = z.object({ ids: z.array(id).max(50) });
export type OrdenFotosCuerpo = z.infer<typeof esquemaOrdenFotos>;
