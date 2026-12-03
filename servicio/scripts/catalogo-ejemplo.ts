import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import {
  AdministrarCobertura,
  AdministrarTarifas,
  CatalogoModule,
  CrearProducto,
  EditarProducto,
  SubirFoto,
} from '../src/modulos/catalogo/index.js';
import { ConfiguracionModule } from '../src/plataforma/config/index.js';
import { PrismaService } from '../src/plataforma/prisma/index.js';
import { RelojModule } from '../src/plataforma/reloj/index.js';
import { resolverRaizServicio } from './herramientas.js';

/** Plazo y tope de cada descarga de foto (CAT27, D6): las mismas cotas que una subida desde la pantalla. */
export const PLAZO_FOTO_MS = 15_000;
export const TOPE_FOTO_BYTES = 10 * 1024 * 1024;

export interface ResultadoCatalogoEjemploCli {
  readonly limpio: boolean;
  readonly mensaje: string;
}

const entero = z.number().int();
export const ESQUEMA_ARCHIVO_EJEMPLO = z.object({
  productos: z.array(
    z.object({
      sku: z.string(),
      nombre: z.string(),
      descripcionCorta: z.string(),
      descripcionLarga: z.string(),
      precioCop: entero,
      activo: z.boolean(),
      pesoGramos: entero.nullish(),
      largoMm: entero.nullish(),
      anchoMm: entero.nullish(),
      altoMm: entero.nullish(),
      fotos: z.array(z.object({ url: z.url(), angulo: z.string().optional() })),
    }),
  ),
  /** `lugar` es solo una ayuda para quien revisa el archivo; el comando usa los códigos DANE. */
  tarifas: z.array(
    z.object({
      lugar: z.string().optional(),
      departamentoId: z.string().nullable(),
      ciudadId: z.string().nullable(),
      pesoMinG: entero,
      pesoMaxG: entero.nullable(),
      rangoMinCop: entero,
      rangoMaxCop: entero,
      diasMin: entero,
      diasMax: entero,
      contraentregaDisponible: z.boolean(),
    }),
  ),
  zonas: z.array(
    z.object({ lugar: z.string().optional(), departamentoId: z.string(), ciudadId: z.string().nullable(), motivo: z.string().nullable().optional() }),
  ),
});

export type ArchivoEjemplo = z.infer<typeof ESQUEMA_ARCHIVO_EJEMPLO>;

/** Lo que el comando necesita de los casos de uso de la API: los mismos que usa la interfaz (D6), nunca un camino de escritura propio. */
export interface DependenciasCatalogoEjemplo {
  readonly crearProducto: Pick<CrearProducto, 'ejecutar'>;
  readonly subirFoto: Pick<SubirFoto, 'ejecutar'>;
  readonly editarProducto: Pick<EditarProducto, 'ejecutar'>;
  readonly tarifas: Pick<AdministrarTarifas, 'crear'>;
  readonly cobertura: Pick<AdministrarCobertura, 'agregar'>;
  readonly descargarFoto: (url: string) => Promise<Buffer>;
}

/** Descarga una foto con `fetch` simple (sin Drive): plazo de 15 s y tope de 10 MB, que se hace valer mientras llega el cuerpo. */
export async function descargarFoto(url: string, descargar: typeof fetch = fetch): Promise<Buffer> {
  const respuesta = await descargar(url, { signal: AbortSignal.timeout(PLAZO_FOTO_MS) });
  if (!respuesta.ok) throw new Error(`respondió ${String(respuesta.status)}`);
  const declarado = Number(respuesta.headers.get('content-length'));
  if (declarado > TOPE_FOTO_BYTES) throw new Error('supera los 10 MB');
  if (respuesta.body === null) throw new Error('llegó sin cuerpo');
  const partes: Uint8Array[] = [];
  let total = 0;
  for await (const parte of respuesta.body as unknown as AsyncIterable<Uint8Array>) {
    total += parte.byteLength;
    if (total > TOPE_FOTO_BYTES) throw new Error('supera los 10 MB');
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

function motivoDe(error: unknown): string {
  return error instanceof Error ? error.message : 'error desconocido';
}

/**
 * Crea el catálogo del archivo con los casos de uso de la API (CAT27): cada producto con sus fotos y, si el archivo lo
 * marca activo y todas sus fotos llegaron, lo activa; después las tarifas y las zonas. Una foto que no se descarga deja su
 * producto inactivo con un aviso y el resto sigue. Una fila que el dominio rechaza se cuenta como problema y hace fallar el
 * comando al final, sin detener lo demás. Solo se nombran SKU, códigos y conteos (R14).
 */
export async function crearCatalogoEjemplo(
  dependencias: DependenciasCatalogoEjemplo,
  archivo: ArchivoEjemplo,
): Promise<ResultadoCatalogoEjemploCli> {
  const avisos: string[] = [];
  const problemas: string[] = [];
  let activos = 0;

  for (const producto of archivo.productos) {
    const { fotos, activo, ...datos } = producto;
    const creado = await dependencias.crearProducto.ejecutar(datos);
    if (!creado.ok) {
      problemas.push(
        creado.razon === 'sku-duplicado'
          ? `${producto.sku}: el SKU ya existe`
          : `${producto.sku}: ${creado.errores.map((e) => `${e.campo}: ${e.problema}`).join('; ')}`,
      );
      continue;
    }
    let fotosCompletas = true;
    for (const foto of fotos) {
      try {
        const subida = await dependencias.subirFoto.ejecutar(creado.producto.id, await dependencias.descargarFoto(foto.url), foto.angulo);
        if (!subida.ok) throw new Error(subida.razon === 'invalida' ? subida.motivo : subida.razon);
      } catch (error) {
        fotosCompletas = false;
        avisos.push(`${producto.sku}: no se pudo cargar una foto (${motivoDe(error)}); queda inactivo`);
      }
    }
    if (activo && fotosCompletas) {
      const resultado = await dependencias.editarProducto.ejecutar(creado.producto.id, { activo: true, actualizado: creado.producto.actualizado });
      if (resultado.ok) activos += 1;
      else problemas.push(`${producto.sku}: no se pudo activar (${resultado.razon})`);
    }
  }

  for (const [indice, tarifa] of archivo.tarifas.entries()) {
    const { lugar, ...datos } = tarifa;
    const resultado = await dependencias.tarifas.crear(datos);
    if (!resultado.ok) {
      const detalle = resultado.razon === 'invalida' ? resultado.errores.map((e) => `${e.campo}: ${e.problema}`).join('; ') : resultado.razon;
      problemas.push(`tarifa ${String(indice + 1)} (${lugar ?? 'sin lugar'}): ${detalle}`);
    }
  }

  for (const [indice, zona] of archivo.zonas.entries()) {
    const { lugar, ...datos } = zona;
    const resultado = await dependencias.cobertura.agregar({ ...datos, motivo: datos.motivo ?? null });
    if (!resultado.ok) {
      const detalle = resultado.razon === 'invalida' ? resultado.errores.map((e) => `${e.campo}: ${e.problema}`).join('; ') : resultado.razon;
      problemas.push(`zona ${String(indice + 1)} (${lugar ?? 'sin lugar'}): ${detalle}`);
    }
  }

  const resumen =
    `catalogo:ejemplo: ${String(archivo.productos.length)} producto(s) leídos, ${String(activos)} activo(s), ` +
    `${String(archivo.tarifas.length)} tarifa(s) y ${String(archivo.zonas.length)} zona(s) sin cobertura.`;
  const lineas = [resumen, ...avisos.map((aviso) => `aviso: ${aviso}`), ...problemas.map((problema) => `problema: ${problema}`)];
  return { limpio: problemas.length === 0, mensaje: lineas.join('\n') };
}

function rutaDelArchivo(argumentos: readonly string[]): string | { readonly error: string } {
  if (argumentos.length === 0) return path.join(resolverRaizServicio(), 'datos-desarrollo/catalogo/ejemplo.json');
  const [bandera, ruta, ...demas] = argumentos;
  if (bandera !== '--archivo' || ruta === undefined || ruta === '' || demas.length > 0) {
    return { error: 'uso: npm run catalogo:ejemplo [-- --archivo <ruta.json>]' };
  }
  return ruta;
}

/** Contexto sin HTTP: la configuración global (única lectora de `process.env`, PLT1), el reloj y el módulo de catálogo. */
@Module({ imports: [ConfiguracionModule, RelojModule, CatalogoModule] })
class ContextoCatalogoEjemplo {}

/**
 * Comando `npm run catalogo:ejemplo` (CAT27, solo desarrollo): se niega sin conectarse si `NODE_ENV` es `production` y, ya
 * conectado, sin escribir nada si la base tiene algún producto. Nunca corre al importar este módulo (A1); el contexto se cierra
 * siempre.
 */
export async function catalogoEjemplo(argumentos: readonly string[]): Promise<ResultadoCatalogoEjemploCli> {
  if (process.env.NODE_ENV === 'production') {
    return { limpio: false, mensaje: 'catalogo:ejemplo: se niega en producción; es un comando solo de desarrollo y no escribió nada.' };
  }
  const ruta = rutaDelArchivo(argumentos);
  if (typeof ruta !== 'string') return { limpio: false, mensaje: `catalogo:ejemplo: ${ruta.error}` };

  let archivo: ArchivoEjemplo;
  try {
    archivo = ESQUEMA_ARCHIVO_EJEMPLO.parse(JSON.parse(await readFile(ruta, 'utf8')));
  } catch {
    return { limpio: false, mensaje: `catalogo:ejemplo: «${ruta}» no es un archivo de ejemplo válido` };
  }

  const contexto = await NestFactory.createApplicationContext(ContextoCatalogoEjemplo, { logger: false });
  try {
    // Los casos de uso no se exportan del módulo (solo la API los usa); el comando los toma del mismo contenedor.
    const tomar = <T>(clase: new (...args: never[]) => T): T => contexto.get(clase, { strict: false });
    if ((await tomar(PrismaService).producto.count()) > 0) {
      return { limpio: false, mensaje: 'catalogo:ejemplo: ya hay productos en la base; no escribió nada.' };
    }
    return await crearCatalogoEjemplo(
      {
        crearProducto: tomar(CrearProducto),
        subirFoto: tomar(SubirFoto),
        editarProducto: tomar(EditarProducto),
        tarifas: tomar(AdministrarTarifas),
        cobertura: tomar(AdministrarCobertura),
        descargarFoto: (url) => descargarFoto(url),
      },
      archivo,
    );
  } catch (error) {
    return { limpio: false, mensaje: `catalogo:ejemplo: fallo inesperado: ${motivoDe(error)}` };
  } finally {
    await contexto.close();
  }
}
