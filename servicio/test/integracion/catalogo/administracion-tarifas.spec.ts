import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { AdministrarTarifas } from '../../../src/modulos/catalogo/aplicacion/administrar-tarifas.js';
import { CotizarEnvio } from '../../../src/modulos/catalogo/aplicacion/cotizar-envio.js';
import type { DatosTarifa } from '../../../src/modulos/catalogo/dominio/validar-tarifa.js';
import { RepositorioEnvioAdminPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-envio-admin-prisma.js';
import { RepositorioEnvioPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-envio-prisma.js';
import { RepositorioParametroCatalogoPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-parametro-prisma.js';
import { RepositorioProductoPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-producto-prisma.js';
import { RepositorioGeografiaPrisma } from '../../../src/modulos/geografia/infraestructura/repositorio-geografia-prisma.js';
import { formatearRangoCop } from '../../../src/compartido/dinero/index.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { ClockFalso } from '../../fakes/clock-falso.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../../soporte/infraestructura.js';

// Fase 13b, T1: tarifas contra Postgres real, con la cotización del bot después de cada cambio (CAT23, CAT24, D2, D3).

const AHORA = new Date('2026-12-03T15:00:00.000Z');
const PRODUCTO_SIN_REGISTRO = 'SKU-NO-EXISTE-13B';

const LUGARES = [
  { id: '05', nombre: 'Antioquia', ciudades: [{ id: '05001', nombre: 'Medellín' }] },
  { id: '08', nombre: 'Atlántico', ciudades: [{ id: '08001', nombre: 'Barranquilla' }] },
  { id: '66', nombre: 'Risaralda', ciudades: [{ id: '66001', nombre: 'Pereira' }] },
  { id: '76', nombre: 'Valle del Cauca', ciudades: [{ id: '76001', nombre: 'Santiago de Cali' }] },
] as const;

let modulo: TestingModule | undefined;

afterEach(async () => {
  if (modulo !== undefined) await modulo.get(PrismaService).tarifaEstimada.deleteMany();
  await modulo?.close();
  modulo = undefined;
});

async function crearContexto() {
  Logger.overrideLogger(false);
  modulo = await Test.createTestingModule({ imports: [ConfiguracionModule, PrismaModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba() }))
    .compile();
  const prisma = modulo.get(PrismaService);
  await prisma.tarifaEstimada.deleteMany();
  for (const departamento of LUGARES) {
    await prisma.departamento.upsert({ where: { id: departamento.id }, update: {}, create: { id: departamento.id, nombre: departamento.nombre } });
    for (const ciudad of departamento.ciudades) {
      await prisma.ciudad.upsert({ where: { id: ciudad.id }, update: {}, create: { id: ciudad.id, departamentoId: departamento.id, nombre: ciudad.nombre } });
    }
  }
  return {
    prisma,
    administrar: new AdministrarTarifas(new RepositorioEnvioAdminPrisma(prisma), new RepositorioGeografiaPrisma(prisma), new ClockFalso(AHORA)),
    cotizar: new CotizarEnvio(new RepositorioProductoPrisma(prisma), new RepositorioParametroCatalogoPrisma(prisma), new RepositorioEnvioPrisma(prisma)),
  };
}

type Contexto = Awaited<ReturnType<typeof crearContexto>>;

function tarifa(extra: Partial<DatosTarifa> = {}): DatosTarifa {
  return {
    departamentoId: null,
    ciudadId: null,
    pesoMinG: 0,
    pesoMaxG: null,
    rangoMinCop: 20000,
    rangoMaxCop: 30000,
    diasMin: 3,
    diasMax: 6,
    contraentregaDisponible: true,
    ...extra,
  };
}

async function crearOk(contexto: Contexto, datos: DatosTarifa) {
  const resultado = await contexto.administrar.crear(datos);
  if (!resultado.ok) throw new Error(`no se creó la tarifa: ${JSON.stringify(resultado)}`);
  return resultado.tarifa;
}

async function rangoHacia(contexto: Contexto, departamento: string, ciudad: string): Promise<string | null> {
  const cotizacion = await contexto.cotizar.ejecutar(PRODUCTO_SIN_REGISTRO, { departamento, ciudad });
  return cotizacion.cobertura ? cotizacion.rangoTexto : null;
}

describe('Administrar tarifas contra Postgres (Fase 13b, T1, integración)', () => {
  it('CAT24 — Una tarifa nueva rige en la siguiente cotización', async () => {
    const contexto = await crearContexto();
    await crearOk(contexto, tarifa());
    expect(await rangoHacia(contexto, 'Risaralda', 'Pereira')).toBe(formatearRangoCop(20000, 30000));

    await crearOk(contexto, tarifa({ departamentoId: '66', ciudadId: '66001', rangoMinCop: 10000, rangoMaxCop: 14000 }));

    expect(await rangoHacia(contexto, 'Risaralda', 'Pereira')).toBe(formatearRangoCop(10000, 14000));
  });

  it('CAT24 — Editar una tarifa sin cambiar su franja no choca consigo misma', async () => {
    const contexto = await crearContexto();
    const nacional = await crearOk(contexto, tarifa({ pesoMaxG: 5000 }));

    const resultado = await contexto.administrar.reemplazar(nacional.id, tarifa({ pesoMaxG: 5000, rangoMinCop: 25000, rangoMaxCop: 35000 }));

    expect(resultado).toMatchObject({ ok: true, tarifa: { id: nacional.id, rangoMinCop: 25000, rangoMaxCop: 35000 } });
    expect(await rangoHacia(contexto, 'Risaralda', 'Pereira')).toBe(formatearRangoCop(25000, 35000));
  });

  it('CAT24 — Una tarifa que se solapa no se crea', async () => {
    const contexto = await crearContexto();
    await crearOk(contexto, tarifa({ departamentoId: '08', pesoMaxG: 5000 }));

    const resultado = await contexto.administrar.crear(tarifa({ departamentoId: '08', pesoMinG: 4000, pesoMaxG: 8000 }));

    expect(resultado).toMatchObject({ ok: false, razon: 'invalida', errores: [{ campo: 'pesoMinG' }] });
    expect(await contexto.prisma.tarifaEstimada.count({ where: { departamentoId: '08' } })).toBe(1);
  });

  it('CAT24 — Borrar la tarifa de una ciudad cae a la del departamento', async () => {
    const contexto = await crearContexto();
    await crearOk(contexto, tarifa({ departamentoId: '05', rangoMinCop: 11000, rangoMaxCop: 15000 }));
    const deMedellin = await crearOk(contexto, tarifa({ departamentoId: '05', ciudadId: '05001', rangoMinCop: 9000, rangoMaxCop: 12000 }));
    expect(await rangoHacia(contexto, 'Antioquia', 'Medellín')).toBe(formatearRangoCop(9000, 12000));

    expect(await contexto.administrar.borrar(deMedellin.id)).toBe(true);

    expect(await rangoHacia(contexto, 'Antioquia', 'Medellín')).toBe(formatearRangoCop(11000, 15000));
    expect(await contexto.administrar.borrar(deMedellin.id)).toBe(false);
  });

  it('CAT24 — La lista sale en orden de especificidad', async () => {
    const contexto = await crearContexto();
    await crearOk(contexto, tarifa({ departamentoId: '76' }));
    await crearOk(contexto, tarifa({ departamentoId: '05', ciudadId: '05001' }));
    await crearOk(contexto, tarifa());

    const lista = await contexto.administrar.listar();

    expect(lista.map((t) => [t.departamento?.nombre ?? null, t.ciudad?.nombre ?? null])).toEqual([
      [null, null],
      ['Antioquia', 'Medellín'],
      ['Valle del Cauca', null],
    ]);
  });

  it('CAT24 — Una ciudad de otro departamento no se guarda', async () => {
    const contexto = await crearContexto();

    const resultado = await contexto.administrar.crear(tarifa({ departamentoId: '05', ciudadId: '76001' }));

    expect(resultado).toMatchObject({ ok: false, razon: 'invalida', errores: [{ campo: 'ciudadId' }] });
    expect(await contexto.prisma.tarifaEstimada.count()).toBe(0);
  });

  it('CAT24 — Reemplazar o borrar una tarifa inexistente no cambia nada', async () => {
    const contexto = await crearContexto();
    const inexistente = '0197c0de-0000-7000-8000-000000000000';

    expect(await contexto.administrar.reemplazar(inexistente, tarifa())).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.administrar.reemplazar('no-es-uuid', tarifa())).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.administrar.borrar(inexistente)).toBe(false);
  });

  it('CAT24 — Dos escrituras simultáneas del mismo destino no dejan franjas solapadas', async () => {
    const contexto = await crearContexto();

    const resultados = await Promise.all(
      Array.from({ length: 8 }, () => contexto.administrar.crear(tarifa({ departamentoId: '66', pesoMinG: 0, pesoMaxG: 5000 }))),
    );

    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok && r.razon === 'invalida')).toHaveLength(7);
    expect(await contexto.prisma.tarifaEstimada.count({ where: { departamentoId: '66' } })).toBe(1);
  });

  it('CAT24 — Dos reemplazos que se cruzan entre destinos no se bloquean entre sí y no pisan nada', async () => {
    const contexto = await crearContexto();
    const a = await crearOk(contexto, tarifa({ departamentoId: '08', pesoMinG: 0, pesoMaxG: 5000 }));
    const b = await crearOk(contexto, tarifa({ departamentoId: '66', pesoMinG: 0, pesoMaxG: 5000 }));

    // Cada una intenta pasar al destino de la otra con la misma franja: los cerrojos se toman en el mismo orden y ambas chocan.
    const resultados = await Promise.all([
      contexto.administrar.reemplazar(a.id, tarifa({ departamentoId: '66', pesoMinG: 0, pesoMaxG: 5000 })),
      contexto.administrar.reemplazar(b.id, tarifa({ departamentoId: '08', pesoMinG: 0, pesoMaxG: 5000 })),
    ]);

    expect(resultados.map((r) => (r.ok ? 'ok' : r.razon))).toEqual(['invalida', 'invalida']);
    const filas = await contexto.prisma.tarifaEstimada.findMany({ select: { id: true, departamentoId: true } });
    expect(new Map(filas.map((f) => [f.id, f.departamentoId]))).toEqual(new Map([[a.id, '08'], [b.id, '66']]));
  });
});
