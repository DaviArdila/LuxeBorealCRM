import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../plataforma/prisma/index.js';
import { ordenarTarifas, ordenarZonas, type TarifaAdmin, type ZonaAdmin } from '../dominio/tarifa-admin.js';
import type { DatosTarifa } from '../dominio/validar-tarifa.js';
import type { DatosZona, RepositorioEnvioAdmin, ResultadoEscrituraTarifa, ValidadorTarifa } from '../puertos/repositorio-envio-admin.js';

const CODIGO_UNICO_VIOLADO = 'P2002';
const PATRON_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Duck-typing del código de Prisma, como el repositorio de productos. */
function esErrorDePrisma(error: unknown, codigo: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { readonly code?: unknown }).code === codigo;
}

type Transaccion = Parameters<Parameters<PrismaService['$transaction']>[0]>[0];

const CON_DESTINO = { departamento: true, ciudad: true } as const;

interface FilaTarifa {
  readonly id: string;
  readonly pesoMinG: number;
  readonly pesoMaxG: number | null;
  readonly rangoMinCop: number;
  readonly rangoMaxCop: number;
  readonly diasMin: number;
  readonly diasMax: number;
  readonly contraentregaDisponible: boolean;
  readonly departamento: { readonly id: string; readonly nombre: string } | null;
  readonly ciudad: { readonly id: string; readonly nombre: string } | null;
}

function aTarifaAdmin(fila: FilaTarifa): TarifaAdmin {
  return {
    id: fila.id,
    departamento: fila.departamento === null ? null : { id: fila.departamento.id, nombre: fila.departamento.nombre },
    ciudad: fila.ciudad === null ? null : { id: fila.ciudad.id, nombre: fila.ciudad.nombre },
    pesoMinG: fila.pesoMinG,
    pesoMaxG: fila.pesoMaxG,
    rangoMinCop: fila.rangoMinCop,
    rangoMaxCop: fila.rangoMaxCop,
    diasMin: fila.diasMin,
    diasMax: fila.diasMax,
    contraentregaDisponible: fila.contraentregaDisponible,
  };
}

interface FilaZona {
  readonly id: string;
  readonly motivo: string | null;
  readonly departamento: { readonly id: string; readonly nombre: string };
  readonly ciudad: { readonly id: string; readonly nombre: string } | null;
}

function aZonaAdmin(fila: FilaZona): ZonaAdmin {
  return {
    id: fila.id,
    departamento: { id: fila.departamento.id, nombre: fila.departamento.nombre },
    ciudad: fila.ciudad === null ? null : { id: fila.ciudad.id, nombre: fila.ciudad.nombre },
    motivo: fila.motivo,
  };
}

/** Clave del cerrojo de un destino: un valor fijo para lo vacío, así la nacional tiene el suyo (D2). */
function claveDestino(departamentoId: string | null, ciudadId: string | null): string {
  return `tarifa:${departamentoId ?? '-'}:${ciudadId ?? '-'}`;
}

/**
 * Adaptador Prisma de {@link RepositorioEnvioAdmin} sobre `tarifa_estimada` y `zona_sin_cobertura` (CAT24, CAT25). Crear y reemplazar corren en una
 * transacción que toma primero `pg_advisory_xact_lock` del destino, después lee sus franjas, valida y escribe (D2): dos
 * escrituras del mismo destino se ordenan y las de destinos distintos no se bloquean. Nunca escribe textos en logs (R14).
 */
@Injectable()
export class RepositorioEnvioAdminPrisma implements RepositorioEnvioAdmin {
  constructor(private readonly prisma: PrismaService) {}

  async listarTarifas(): Promise<readonly TarifaAdmin[]> {
    const filas = await this.prisma.tarifaEstimada.findMany({ include: CON_DESTINO });
    return ordenarTarifas(filas.map(aTarifaAdmin));
  }

  async crearTarifa(datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa> {
    return this.prisma.$transaction(async (tx) => {
      await bloquear(tx, [claveDestino(datos.departamentoId, datos.ciudadId)]);
      const errores = validar(await franjasDe(tx, datos, undefined));
      if (errores.length > 0) return { ok: false, razon: 'invalida', errores };
      const fila = await tx.tarifaEstimada.create({ data: { ...datos, creado: ahora, actualizado: ahora }, include: CON_DESTINO });
      return { ok: true, tarifa: aTarifaAdmin(fila) };
    });
  }

  async reemplazarTarifa(id: string, datos: DatosTarifa, validar: ValidadorTarifa, ahora: Date): Promise<ResultadoEscrituraTarifa> {
    if (!PATRON_UUID.test(id)) return { ok: false, razon: 'inexistente' };
    return this.prisma.$transaction(async (tx) => {
      // Se bloquea el destino nuevo y el viejo (en orden, sin abrazos mortales) y se vuelve a leer la fila ya bloqueada:
      // si otro admin la movió mientras tanto, se repite con el destino que de verdad tiene.
      for (let intento = 0; intento < 3; intento += 1) {
        const previa = await tx.tarifaEstimada.findUnique({ where: { id }, select: { departamentoId: true, ciudadId: true } });
        if (previa === null) return { ok: false, razon: 'inexistente' };
        const claveVieja = claveDestino(previa.departamentoId, previa.ciudadId);
        await bloquear(tx, [claveVieja, claveDestino(datos.departamentoId, datos.ciudadId)]);
        const actual = await tx.tarifaEstimada.findUnique({ where: { id }, select: { departamentoId: true, ciudadId: true } });
        if (actual === null) return { ok: false, razon: 'inexistente' };
        if (claveDestino(actual.departamentoId, actual.ciudadId) !== claveVieja) continue;
        const errores = validar(await franjasDe(tx, datos, id));
        if (errores.length > 0) return { ok: false, razon: 'invalida', errores };
        const fila = await tx.tarifaEstimada.update({ where: { id }, data: { ...datos, actualizado: ahora }, include: CON_DESTINO });
        return { ok: true, tarifa: aTarifaAdmin(fila) };
      }
      throw new Error('La tarifa cambió de destino varias veces mientras se reemplazaba');
    });
  }

  async borrarTarifa(id: string): Promise<boolean> {
    if (!PATRON_UUID.test(id)) return false;
    const { count } = await this.prisma.tarifaEstimada.deleteMany({ where: { id } });
    return count > 0;
  }

  async listarZonas(): Promise<readonly ZonaAdmin[]> {
    const filas = await this.prisma.zonaSinCobertura.findMany({ include: { departamento: true, ciudad: true } });
    return ordenarZonas(filas.map(aZonaAdmin));
  }

  async agregarZona(datos: DatosZona, ahora: Date): Promise<ZonaAdmin | 'duplicada'> {
    try {
      const fila = await this.prisma.zonaSinCobertura.create({ data: { ...datos, creado: ahora, actualizado: ahora }, include: { departamento: true, ciudad: true } });
      return aZonaAdmin(fila);
    } catch (error) {
      if (esErrorDePrisma(error, CODIGO_UNICO_VIOLADO)) return 'duplicada';
      throw error;
    }
  }

  async quitarZona(id: string): Promise<boolean> {
    if (!PATRON_UUID.test(id)) return false;
    const { count } = await this.prisma.zonaSinCobertura.deleteMany({ where: { id } });
    return count > 0;
  }
}

/** Claves ordenadas y sin repetir: dos transacciones que cruzan destinos siempre las toman en el mismo orden. */
async function bloquear(tx: Transaccion, claves: readonly string[]): Promise<void> {
  for (const clave of [...new Set(claves)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${clave}))`;
  }
}

async function franjasDe(tx: Transaccion, destino: DatosTarifa, excluirId: string | undefined) {
  const filas = await tx.tarifaEstimada.findMany({
    where: { departamentoId: destino.departamentoId, ciudadId: destino.ciudadId, ...(excluirId === undefined ? {} : { id: { not: excluirId } }) },
    select: { pesoMinG: true, pesoMaxG: true },
  });
  return filas.map((fila) => ({ min: fila.pesoMinG, max: fila.pesoMaxG }));
}
