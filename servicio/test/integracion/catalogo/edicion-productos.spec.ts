import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrearProducto } from '../../../src/modulos/catalogo/aplicacion/crear-producto.js';
import { EditarProducto } from '../../../src/modulos/catalogo/aplicacion/editar-producto.js';
import { ListarProductosActivos } from '../../../src/modulos/catalogo/aplicacion/listar-productos-activos.js';
import { ObtenerCatalogoCompacto } from '../../../src/modulos/catalogo/aplicacion/obtener-catalogo-compacto.js';
import { ObtenerFichaProducto } from '../../../src/modulos/catalogo/aplicacion/obtener-ficha-producto.js';
import type { ProductoAdmin } from '../../../src/modulos/catalogo/dominio/producto-admin.js';
import { CacheCatalogoRedis } from '../../../src/modulos/catalogo/infraestructura/cache-catalogo-redis.js';
import { RepositorioCatalogoAdminPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-catalogo-admin-prisma.js';
import { RepositorioProductoPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-producto-prisma.js';
import type { CacheCatalogo } from '../../../src/modulos/catalogo/puertos/cache-catalogo.js';
import { formatearCop } from '../../../src/compartido/dinero/index.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { REDIS_CLIENTE, RedisModule } from '../../../src/plataforma/redis/index.js';
import { ClockFalso } from '../../fakes/clock-falso.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../../soporte/infraestructura.js';

// Fase 13a, T2: edición, activación y caché contra Postgres y Redis reales (CAT17, CAT18).

const PREFIJO_SKU = 'SKU-EDI-';
const AHORA = new Date('2026-12-03T15:00:00.000Z');

let modulo: TestingModule | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  if (modulo !== undefined) await modulo.get(PrismaService).producto.deleteMany({ where: { sku: { startsWith: PREFIJO_SKU } } });
  await modulo?.close();
  modulo = undefined;
});

async function crearContexto(cacheFalsa?: CacheCatalogo) {
  Logger.overrideLogger(false);
  modulo = await Test.createTestingModule({ imports: [ConfiguracionModule, PrismaModule, RedisModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba() }))
    .compile();
  const prisma = modulo.get(PrismaService);
  const reloj = new ClockFalso(AHORA);
  const repositorio = new RepositorioCatalogoAdminPrisma(prisma);
  const cache = cacheFalsa ?? new CacheCatalogoRedis(modulo.get(REDIS_CLIENTE), reloj);
  const repositorioBot = new RepositorioProductoPrisma(prisma);
  return {
    prisma,
    reloj,
    cache,
    crear: new CrearProducto(repositorio, cache, reloj),
    editar: new EditarProducto(repositorio, cache, reloj),
    catalogoCompacto: new ObtenerCatalogoCompacto(new ListarProductosActivos(repositorioBot, cache)),
    ficha: new ObtenerFichaProducto(repositorioBot),
  };
}

type Contexto = Awaited<ReturnType<typeof crearContexto>>;

async function producto(contexto: Contexto, sufijo: string, conFoto = false): Promise<ProductoAdmin> {
  const resultado = await contexto.crear.ejecutar({
    sku: `${PREFIJO_SKU}${sufijo}`,
    nombre: `Bolso ${sufijo}`,
    descripcionCorta: 'Bolso de cuero',
    descripcionLarga: 'Bolso de cuero con correa ajustable.',
    precioCop: 50000,
  });
  if (!resultado.ok) throw new Error(`no se creó el producto ${sufijo}`);
  if (conFoto) {
    await contexto.prisma.foto.create({ data: { productoId: resultado.producto.id, orden: 0, claveArchivo: `productos/${resultado.producto.id}/f.jpg`, esPortada: true } });
  }
  return resultado.producto;
}

describe('Editar productos contra Postgres (Fase 13a, T2, integración)', () => {
  it('CAT17 — Editar el precio con la versión vigente guarda el cambio', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '1');
    contexto.reloj.avanzar(60_000);

    const resultado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, precioCop: 62000 });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.producto.precioCop).toBe(62000);
    expect(resultado.producto.nombre).toBe(creado.nombre);
    expect(resultado.producto.actualizado.getTime()).toBeGreaterThan(creado.actualizado.getTime());
    expect(resultado.producto.actualizado).toEqual(contexto.reloj.ahora());
  });

  it('CAT17 — Una versión vieja se rechaza sin pisar', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '2');
    contexto.reloj.avanzar(1000);
    const primero = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, nombre: 'Del primero' });
    expect(primero.ok).toBe(true);

    contexto.reloj.avanzar(1000);
    const segundo = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, nombre: 'Del segundo' });

    expect(segundo).toEqual({ ok: false, razon: 'modificado' });
    expect((await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } })).nombre).toBe('Del primero');
  });

  it('CAT17 — Dos ediciones simultáneas con la misma versión dejan una sola ganadora', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '3');
    contexto.reloj.avanzar(1000);

    const resultados = await Promise.all([
      contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, precioCop: 70000 }),
      contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, precioCop: 80000 }),
    ]);

    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok && r.razon === 'modificado')).toHaveLength(1);
  });

  it('CAT17 — El SKU no se edita', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '4');
    contexto.reloj.avanzar(1000);

    // La interfaz responde 400 a un cuerpo con `sku` (T4); aquí el caso de uso ignora cualquier `sku` que se cuele.
    const cambios = { actualizado: creado.actualizado, precioCop: 51000, sku: 'SKU-OTRO' };
    const resultado = await contexto.editar.ejecutar(creado.id, cambios);

    expect(resultado.ok).toBe(true);
    expect((await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } })).sku).toBe(creado.sku);
  });

  it('CAT17 — Un producto sin fotos no se activa', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '5');
    contexto.reloj.avanzar(1000);

    const resultado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, activo: true });

    expect(resultado).toEqual({ ok: false, razon: 'sin-fotos' });
    const fila = await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } });
    expect(fila).toMatchObject({ activo: false, actualizado: creado.actualizado });
  });

  it('CAT17 — Un producto con fotos se activa y se desactiva', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '6', true);
    contexto.reloj.avanzar(1000);

    const activado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, activo: true });
    expect(activado).toMatchObject({ ok: true, producto: { activo: true, totalFotos: 1 } });
    if (!activado.ok) return;

    contexto.reloj.avanzar(1000);
    const desactivado = await contexto.editar.ejecutar(creado.id, { actualizado: activado.producto.actualizado, activo: false });
    expect(desactivado).toMatchObject({ ok: true, producto: { activo: false } });
  });

  it('CAT17 — Un producto inexistente o un cambio inválido no escriben nada', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '7');
    contexto.reloj.avanzar(1000);

    expect(await contexto.editar.ejecutar('0197c0de-0000-7000-8000-000000000000', { actualizado: AHORA })).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.editar.ejecutar('no-es-un-uuid', { actualizado: AHORA })).toEqual({ ok: false, razon: 'inexistente' });

    const invalido = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, nombre: 'x'.repeat(30), precioCop: 0 });
    expect(invalido).toMatchObject({ ok: false, razon: 'invalido' });
    if (invalido.ok || invalido.razon !== 'invalido') return;
    expect(invalido.errores.map((e) => e.campo)).toEqual(['nombre', 'precioCop']);
    expect((await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } })).actualizado).toEqual(creado.actualizado);
  });

  it('CAT17 — Una medida enviada como null se borra y una ausente se conserva', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '8');
    contexto.reloj.avanzar(1000);
    const conMedidas = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, pesoGramos: 300, largoMm: 120 });
    if (!conMedidas.ok) throw new Error('no se guardaron las medidas');
    contexto.reloj.avanzar(1000);

    const resultado = await contexto.editar.ejecutar(creado.id, { actualizado: conMedidas.producto.actualizado, pesoGramos: null });

    expect(resultado).toMatchObject({ ok: true, producto: { pesoGramos: null, largoMm: 120 } });
  });

  it('CAT17 — Crear, editar, activar y desactivar escriben siempre actualizado con el Clock', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '9', true);
    const leer = async () => (await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } })).actualizado;
    expect(await leer()).toEqual(AHORA);

    let version = creado.actualizado;
    for (const cambios of [{ precioCop: 55000 }, { activo: true }, { activo: false }]) {
      contexto.reloj.avanzar(5000);
      const resultado = await contexto.editar.ejecutar(creado.id, { actualizado: version, ...cambios });
      if (!resultado.ok) throw new Error('la edición debía guardarse');
      expect(await leer()).toEqual(contexto.reloj.ahora());
      version = resultado.producto.actualizado;
    }
  });
});

describe('Caché del catálogo tras escribir (Fase 13a, T2, integración)', () => {
  it('CAT18 — Un producto activado aparece en el catálogo compacto del siguiente turno', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '10', true);
    expect(await contexto.catalogoCompacto.ejecutar()).not.toContain(creado.nombre);
    expect(await contexto.cache.obtenerVigente()).not.toBeNull();
    contexto.reloj.avanzar(1000);

    await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, activo: true });

    expect(await contexto.catalogoCompacto.ejecutar()).toContain(creado.nombre);
  });

  it('CAT18 — Un precio editado sale en la siguiente ficha', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '11', true);
    contexto.reloj.avanzar(1000);
    const activado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, activo: true });
    if (!activado.ok) throw new Error('no se activó');
    expect((await contexto.ficha.ejecutar(creado.sku)).precioTexto).toBe(formatearCop(50000));

    contexto.reloj.avanzar(1000);
    await contexto.editar.ejecutar(creado.id, { actualizado: activado.producto.actualizado, precioCop: 64000 });

    expect((await contexto.ficha.ejecutar(creado.sku)).precioTexto).toBe(formatearCop(64000));
  });

  it('CAT18 — Si Redis falla al invalidar, la escritura queda guardada', async () => {
    const cacheCaida: CacheCatalogo = {
      obtenerVigente: () => Promise.resolve(null),
      reemplazar: () => Promise.resolve(),
      invalidar: () => Promise.reject(new Error('Redis no responde')),
    };
    const contexto = await crearContexto(cacheCaida);
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const creado = await producto(contexto, '12');
    aviso.mockClear();
    contexto.reloj.avanzar(1000);

    const resultado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, nombre: 'Nombre secreto', precioCop: 77000 });

    expect(resultado.ok).toBe(true);
    const fila = await contexto.prisma.producto.findUniqueOrThrow({ where: { id: creado.id } });
    expect(fila).toMatchObject({ nombre: 'Nombre secreto', precioCop: 77000 });
    expect(aviso).toHaveBeenCalledTimes(1);
    const carga: unknown = aviso.mock.calls[0]?.[0];
    expect(carga).toEqual({ evento: 'catalogo.cache-no-invalidada', productoId: creado.id });
    expect(JSON.stringify(carga)).not.toContain('secreto');
  });
});
