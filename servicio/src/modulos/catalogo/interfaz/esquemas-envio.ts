import { z } from 'zod';

/**
 * Esquemas de la API de tarifas y cobertura (CAT24, CAT25): cubren solo la **forma** (tipos y topes absurdos con `400`);
 * las reglas (rangos, solapes, geografía) las decide el dominio y responde `422`. Por eso los números de una tarifa pueden
 * faltar o venir fraccionados: son un `422 tarifa-invalida` con el error del campo, no un `400`.
 */

const id = z.uuid();
const lugar = z.object({ id: z.string(), nombre: z.string() });
const codigo = z.string().max(10).nullable().optional();

export const esquemaIdEnvio = id;

// --- Respuestas -------------------------------------------------------------------------------------------------------

export const esquemaTarifa = z.object({
  id,
  departamento: lugar.nullable(),
  ciudad: lugar.nullable(),
  pesoMinG: z.int(),
  pesoMaxG: z.int().nullable(),
  rangoMinCop: z.int(),
  rangoMaxCop: z.int(),
  diasMin: z.int(),
  diasMax: z.int(),
  contraentregaDisponible: z.boolean(),
});
export type TarifaRespuesta = z.infer<typeof esquemaTarifa>;

export const esquemaListaTarifas = z.array(esquemaTarifa);

export const esquemaZona = z.object({ id, departamento: lugar, ciudad: lugar.nullable(), motivo: z.string().nullable() });
export type ZonaRespuesta = z.infer<typeof esquemaZona>;

export const esquemaListaZonas = z.array(esquemaZona);

// --- Entradas ---------------------------------------------------------------------------------------------------------

/** El mismo cuerpo crea (`POST`) y reemplaza (`PUT`) una tarifa: el destino vacío es nacional. */
export const esquemaCuerpoTarifa = z.object({
  departamentoId: codigo,
  ciudadId: codigo,
  pesoMinG: z.number().optional(),
  pesoMaxG: z.number().nullable().optional(),
  rangoMinCop: z.number().optional(),
  rangoMaxCop: z.number().optional(),
  diasMin: z.number().optional(),
  diasMax: z.number().optional(),
  contraentregaDisponible: z.boolean(),
});
export type CuerpoTarifa = z.infer<typeof esquemaCuerpoTarifa>;

export const esquemaCuerpoZona = z.object({
  departamentoId: z.string().min(1).max(10),
  ciudadId: codigo,
  motivo: z.string().max(1000).nullable().optional(),
});
export type CuerpoZona = z.infer<typeof esquemaCuerpoZona>;
