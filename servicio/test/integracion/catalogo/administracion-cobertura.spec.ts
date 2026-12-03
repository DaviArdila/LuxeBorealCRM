import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { AdministrarCobertura } from '../../../src/modulos/catalogo/aplicacion/administrar-cobertura.js';
import { AdministrarTarifas } from '../../../src/modulos/catalogo/aplicacion/administrar-tarifas.js';
import { CotizarEnvio } from '../../../src/modulos/catalogo/aplicacion/cotizar-envio.js';
import { RepositorioEnvioAdminPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-envio-admin-prisma.js';
import { RepositorioEnvioPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-envio-prisma.js';
import { RepositorioParametroCatalogoPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-parametro-prisma.js';
import { RepositorioProductoPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-producto-prisma.js';
import { RepositorioGeografiaPrisma } from '../../../src/modulos/geografia/infraestructura/repositorio-geografia-prisma.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { ClockFalso } from '../../fakes/clock-falso.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../../soporte/infraestructura.js';

// Fase 13b, T2: zonas sin cobertura contra Postgres real, con la cotización del bot después de cada cambio (CAT25, D3).

const AHORA = new Date('2026-12-03T15:00:00.000Z');
const PRODUCTO_SIN_REGISTRO = 'SKU-NO-EXISTE-13B';

const LUGARES = [
  { id: '05', nombre: 'Antioquia', ciudades: [{ id: '05001', nombre: 'Medellín' }] },
  { id: '27', nombre: 'Chocó', ciudades: [{ id: '27001', nombre: 'Quibdó' }] },
  { id: '76', nombre: 'Valle del Cauca', ciudades: [{ id: '76001', nombre: 'Santiago de Cali' }] },
  { id: '91', nombre: 'Amazonas', ciudades: [{ id: '91001', nombre: 'Leticia' }, { id: '91540', nombre: 'Puerto Nariño' }] },
  { id: '97', nombre: 'Vaupés', ciudades: [{ id: '97001', nombre: 'Mitú' }] },
] as const;

let modulo: TestingModule | undefined;

afterEach(async () => {
  if (modulo !== undefined) {
    const prisma = modulo.get(PrismaService);
    await prisma.zonaSinCobertura.deleteMany();
    await prisma.tarifaEstimada.deleteMany();
  }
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
  await prisma.zonaSinCobertura.deleteMany();
  await prisma.tarifaEstimada.deleteMany();
  for (const departamento of LUGARES) {
    await prisma.departamento.upsert({ where: { id: departamento.id }, update: {}, create: { id: departamento.id, nombre: departamento.nombre } });
    for (const ciudad of departamento.ciudades) {
      await prisma.ciudad.upsert({ where: { id: ciudad.id }, update: {}, create: { id: ciudad.id, departamentoId: departamento.id, nombre: ciudad.nombre } });
    }
  }
  const repositorio = new RepositorioEnvioAdminPrisma(prisma);
  const geografia = new RepositorioGeografiaPrisma(prisma);
  const reloj = new ClockFalso(AHORA);
  return {
    prisma,
    cobertura: new AdministrarCobertura(repositorio, geografia, reloj),
    tarifas: new AdministrarTarifas(repositorio, geografia, reloj),
    cotizar: new CotizarEnvio(new RepositorioProductoPrisma(prisma), new RepositorioParametroCatalogoPrisma(prisma), new RepositorioEnvioPrisma(prisma)),
  };
}

type Contexto = Awaited<ReturnType<typeof crearContexto>>;

async function tarifa(contexto: Contexto, departamentoId: string | null): Promise<void> {
  const resultado = await contexto.tarifas.crear({
    departamentoId,
    ciudadId: null,
    pesoMinG: 0,
    pesoMaxG: null,
    rangoMinCop: 20000,
    rangoMaxCop: 30000,
    diasMin: 3,
    diasMax: 6,
    contraentregaDisponible: true,
  });
  if (!resultado.ok) throw new Error('no se creó la tarifa');
}

async function agregarOk(contexto: Contexto, departamentoId: string, ciudadId: string | null, motivo?: string) {
  const resultado = await contexto.cobertura.agregar({ departamentoId, ciudadId, motivo });
  if (!resultado.ok) throw new Error(`no se agregó la zona: ${JSON.stringify(resultado)}`);
  return resultado.zona;
}

async function cubierto(contexto: Contexto, departamento: string, ciudad: string): Promise<boolean> {
  return (await contexto.cotizar.ejecutar(PRODUCTO_SIN_REGISTRO, { departamento, ciudad })).cobertura;
}

describe('Administrar cobertura contra Postgres (Fase 13b, T2, integración)', () => {
  it('CAT25 — Una ciudad excluida no se cotiza aunque tenga tarifa', async () => {
    const contexto = await crearContexto();
    await tarifa(contexto, '91');
    expect(await cubierto(contexto, 'Amazonas', 'Leticia')).toBe(true);

    await agregarOk(contexto, '91', '91001', 'Sin transportadora');

    expect(await cubierto(contexto, 'Amazonas', 'Leticia')).toBe(false);
    expect(await cubierto(contexto, 'Amazonas', 'Puerto Nariño')).toBe(true);
  });

  it('CAT25 — Excluir un departamento entero', async () => {
    const contexto = await crearContexto();
    await tarifa(contexto, null);
    expect(await cubierto(contexto, 'Chocó', 'Quibdó')).toBe(true);

    await agregarOk(contexto, '27', null);

    expect(await cubierto(contexto, 'Chocó', 'Quibdó')).toBe(false);
  });

  it('CAT25 — Una zona repetida se rechaza', async () => {
    const contexto = await crearContexto();
    await agregarOk(contexto, '27', null);

    expect(await contexto.cobertura.agregar({ departamentoId: '27', ciudadId: null })).toEqual({ ok: false, razon: 'duplicada' });
    expect(await contexto.prisma.zonaSinCobertura.count({ where: { departamentoId: '27' } })).toBe(1);
  });

  it('CAT25 — La misma ciudad repetida y dos altas simultáneas dejan una sola zona', async () => {
    const contexto = await crearContexto();

    const resultados = await Promise.all(Array.from({ length: 6 }, () => contexto.cobertura.agregar({ departamentoId: '91', ciudadId: '91001' })));

    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok && r.razon === 'duplicada')).toHaveLength(5);
  });

  it('CAT25 — Quitar una zona devuelve la cobertura', async () => {
    const contexto = await crearContexto();
    await tarifa(contexto, null);
    const zona = await agregarOk(contexto, '97', null);
    expect(await cubierto(contexto, 'Vaupés', 'Mitú')).toBe(false);

    expect(await contexto.cobertura.quitar(zona.id)).toBe(true);

    expect(await cubierto(contexto, 'Vaupés', 'Mitú')).toBe(true);
    expect(await contexto.cobertura.quitar(zona.id)).toBe(false);
    expect(await contexto.cobertura.quitar('no-es-uuid')).toBe(false);
  });

  it('CAT25 — Una ciudad de otro departamento o un código inexistente son zona inválida', async () => {
    const contexto = await crearContexto();

    expect(await contexto.cobertura.agregar({ departamentoId: '05', ciudadId: '76001' })).toMatchObject({ ok: false, razon: 'invalida', errores: [{ campo: 'ciudadId' }] });
    expect(await contexto.cobertura.agregar({ departamentoId: '98', ciudadId: null })).toMatchObject({ ok: false, razon: 'invalida', errores: [{ campo: 'departamentoId' }] });
    expect(await contexto.cobertura.agregar({ departamentoId: '27', ciudadId: null, motivo: 'x'.repeat(121) })).toMatchObject({ ok: false, razon: 'invalida', errores: [{ campo: 'motivo' }] });
    expect(await contexto.prisma.zonaSinCobertura.count()).toBe(0);
  });

  it('CAT25 — La lista sale por departamento y ciudad, con el departamento entero primero', async () => {
    const contexto = await crearContexto();
    await agregarOk(contexto, '91', '91540');
    await agregarOk(contexto, '27', null);
    await agregarOk(contexto, '91', null);
    await agregarOk(contexto, '91', '91001', 'Motivo');

    const lista = await contexto.cobertura.listar();

    expect(lista.map((z) => [z.departamento.nombre, z.ciudad?.nombre ?? null, z.motivo])).toEqual([
      ['Amazonas', null, null],
      ['Amazonas', 'Leticia', 'Motivo'],
      ['Amazonas', 'Puerto Nariño', null],
      ['Chocó', null, null],
    ]);
  });
});
