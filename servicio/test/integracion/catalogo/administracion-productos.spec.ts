import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrearProducto } from '../../../src/modulos/catalogo/aplicacion/crear-producto.js';
import { CacheCatalogoRedis } from '../../../src/modulos/catalogo/infraestructura/cache-catalogo-redis.js';
import { RepositorioCatalogoAdminPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-catalogo-admin-prisma.js';
import type { DatosProducto } from '../../../src/modulos/catalogo/dominio/validar-producto.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { REDIS_CLIENTE, RedisModule } from '../../../src/plataforma/redis/index.js';
import { ClockFalso } from '../../fakes/clock-falso.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../../soporte/infraestructura.js';

// Fase 13a, T1: creación de productos contra Postgres y Redis reales (CAT16).

const PREFIJO_SKU = 'SKU-ADM-';
const AHORA = new Date('2026-12-03T15:00:00.000Z');

let modulo: TestingModule | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  if (modulo !== undefined) await modulo.get(PrismaService).producto.deleteMany({ where: { sku: { startsWith: PREFIJO_SKU } } });
  await modulo?.close();
  modulo = undefined;
});

async function crearContexto() {
  Logger.overrideLogger(false);
  modulo = await Test.createTestingModule({ imports: [ConfiguracionModule, PrismaModule, RedisModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba() }))
    .compile();
  const prisma = modulo.get(PrismaService);
  const reloj = new ClockFalso(AHORA);
  const repositorio = new RepositorioCatalogoAdminPrisma(prisma);
  const cache = new CacheCatalogoRedis(modulo.get(REDIS_CLIENTE), reloj);
  return { prisma, reloj, repositorio, cache, crear: new CrearProducto(repositorio, cache, reloj) };
}

function datos(sufijo: string, cambios: Partial<DatosProducto> = {}): DatosProducto {
  return {
    sku: `${PREFIJO_SKU}${sufijo}`,
    nombre: `Gorra ${sufijo}`,
    descripcionCorta: 'Gorra de lana',
    descripcionLarga: 'Gorra de lana merino para el frío.',
    precioCop: 45000,
    ...cambios,
  };
}

describe('Crear productos contra Postgres (Fase 13a, T1, integración)', () => {
  it('CAT16 — Un producto válido se crea inactivo', async () => {
    const { crear, prisma } = await crearContexto();

    const resultado = await crear.ejecutar(datos('0101', { sku: `${PREFIJO_SKU.toLowerCase()}0101` }));

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.producto).toMatchObject({ sku: `${PREFIJO_SKU}0101`, activo: false, totalFotos: 0, precioCop: 45000 });
    expect(resultado.producto.actualizado).toEqual(AHORA);
    const fila = await prisma.producto.findUniqueOrThrow({ where: { id: resultado.producto.id }, include: { fotos: true } });
    expect(fila).toMatchObject({ activo: false, creado: AHORA, actualizado: AHORA });
    expect(fila.fotos).toHaveLength(0);
  });

  it('CAT16 — Un SKU repetido no se crea', async () => {
    const { crear, prisma } = await crearContexto();
    const primero = await crear.ejecutar(datos('0102'));
    expect(primero.ok).toBe(true);

    const repetido = await crear.ejecutar(datos('0102', { sku: `${PREFIJO_SKU.toLowerCase()}0102`, nombre: 'Otro nombre' }));

    expect(repetido).toEqual({ ok: false, razon: 'sku-duplicado' });
    expect(await prisma.producto.count({ where: { sku: `${PREFIJO_SKU}0102` } })).toBe(1);
    expect((await prisma.producto.findUniqueOrThrow({ where: { sku: `${PREFIJO_SKU}0102` } })).nombre).toBe('Gorra 0102');
  });

  it('CAT16 — Un SKU repetido se rechaza también si el producto existente está activo, y dos creaciones simultáneas dejan una', async () => {
    const { crear, prisma } = await crearContexto();
    await prisma.producto.create({
      data: { sku: `${PREFIJO_SKU}0103`, nombre: 'Activo', descripcionCorta: 'c', descripcionLarga: 'l', precioCop: 1000, activo: true },
    });

    expect(await crear.ejecutar(datos('0103'))).toEqual({ ok: false, razon: 'sku-duplicado' });

    const resultados = await Promise.all([crear.ejecutar(datos('0104')), crear.ejecutar(datos('0104'))]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok && r.razon === 'sku-duplicado')).toHaveLength(1);
    expect(await prisma.producto.count({ where: { sku: `${PREFIJO_SKU}0104` } })).toBe(1);
  });

  it('CAT16 — Un producto inválido responde 422 con los errores por campo', async () => {
    const { crear, prisma } = await crearContexto();

    const resultado = await crear.ejecutar(datos('0105', { nombre: '', precioCop: -1 }));

    expect(resultado.ok).toBe(false);
    if (resultado.ok || resultado.razon !== 'invalido') throw new Error('se esperaba un producto inválido');
    expect(resultado.errores.map((e) => e.campo)).toEqual(['nombre', 'precioCop']);
    expect(await prisma.producto.count({ where: { sku: `${PREFIJO_SKU}0105` } })).toBe(0);
  });

  it('CAT18 — Crear un producto descarta la caché del catálogo compacto', async () => {
    const { crear, cache } = await crearContexto();
    await cache.reemplazar([]);
    expect(await cache.obtenerVigente()).toEqual([]);

    await crear.ejecutar(datos('0106'));

    expect(await cache.obtenerVigente()).toBeNull();
  });
});
