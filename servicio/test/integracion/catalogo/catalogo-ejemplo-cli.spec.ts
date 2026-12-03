import path from 'node:path';
import { Test } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { catalogoEjemplo } from '../../../scripts/catalogo-ejemplo.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { iniciarServidorFotosFixture, type ServidorFotosFixture } from '../../fixtures/catalogo/servidor-fotos.js';
import {
  bucketMinioDePrueba,
  credencialesMinioDePrueba,
  urlMinioDePrueba,
  urlPostgresDePrueba,
  urlRedisDePrueba,
} from '../../soporte/infraestructura.js';

/**
 * Comando `catalogo:ejemplo` de punta a punta (Fase 13b, T5, CAT27): ejercita `scripts/catalogo-ejemplo.ts` tal cual lo
 * invoca `npm run catalogo:ejemplo`, contra Postgres, Redis y MinIO reales y un servidor HTTP local que sirve las fotos
 * del fixture (nunca la red real). El archivo de ejemplo del repositorio lo valida un test unitario del script.
 */
const FIXTURES = path.join(import.meta.dirname, '../../fixtures/catalogo');
const ARCHIVO = path.join(FIXTURES, 'ejemplo-prueba.json');
const ARCHIVO_FOTO_ROTA = path.join(FIXTURES, 'ejemplo-foto-rota.json');

const CLAVES_ENTORNO = [
  'NODE_ENV',
  'DATABASE_URL',
  'REDIS_URL',
  'MINIO_ENDPOINT',
  'MINIO_PUERTO',
  'MINIO_SSL',
  'MINIO_ACCESS_KEY',
  'MINIO_SECRET_KEY',
  'MINIO_BUCKET',
  'MINIO_URL_PUBLICA',
  'LOG_LEVEL',
] as const;

/** El comando arma su propio contexto, que lee `process.env` (única lectura, PLT1): se apunta a la infraestructura del worker. */
function fijarEntorno(nodeEnv: 'test' | 'production'): () => void {
  const originales = Object.fromEntries(CLAVES_ENTORNO.map((clave) => [clave, process.env[clave]]));
  const minio = new URL(urlMinioDePrueba());
  const { accessKeyId, secretAccessKey } = credencialesMinioDePrueba();
  process.env.NODE_ENV = nodeEnv;
  process.env.LOG_LEVEL = 'silent';
  process.env.DATABASE_URL = urlPostgresDePrueba();
  process.env.REDIS_URL = urlRedisDePrueba();
  process.env.MINIO_ENDPOINT = minio.hostname;
  process.env.MINIO_PUERTO = minio.port;
  process.env.MINIO_SSL = String(minio.protocol === 'https:');
  process.env.MINIO_ACCESS_KEY = accessKeyId;
  process.env.MINIO_SECRET_KEY = secretAccessKey;
  process.env.MINIO_BUCKET = bucketMinioDePrueba();
  delete process.env.MINIO_URL_PUBLICA;
  return () => {
    for (const clave of CLAVES_ENTORNO) {
      const original = originales[clave];
      if (original === undefined) delete process.env[clave];
      else process.env[clave] = original;
    }
  };
}

async function conPrisma<T>(accion: (prisma: PrismaService) => Promise<T>): Promise<T> {
  const modulo = await Test.createTestingModule({ imports: [ConfiguracionModule, PrismaModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba() }))
    .compile();
  try {
    return await accion(modulo.get(PrismaService));
  } finally {
    await modulo.close();
  }
}

async function vaciarCatalogo(prisma: PrismaService): Promise<void> {
  await prisma.zonaSinCobertura.deleteMany();
  await prisma.tarifaEstimada.deleteMany();
  await prisma.foto.deleteMany();
  await prisma.producto.deleteMany();
}

/** Los lugares que usan los archivos de prueba, con sus códigos DANE. */
async function sembrarGeografiaMinima(prisma: PrismaService): Promise<void> {
  await prisma.departamento.upsert({ where: { id: '05' }, update: {}, create: { id: '05', nombre: 'Antioquia' } });
  await prisma.ciudad.upsert({ where: { id: '05001' }, update: {}, create: { id: '05001', departamentoId: '05', nombre: 'Medellín' } });
  await prisma.departamento.upsert({ where: { id: '91' }, update: {}, create: { id: '91', nombre: 'Amazonas' } });
}

describe('Comando catalogo:ejemplo de punta a punta (CAT27)', () => {
  let servidorFotos: ServidorFotosFixture;
  let restaurarEntorno: (() => void) | undefined;

  beforeAll(async () => {
    servidorFotos = await iniciarServidorFotosFixture();
    await conPrisma(async (prisma) => {
      await vaciarCatalogo(prisma);
      await sembrarGeografiaMinima(prisma);
    });
  }, 30_000);

  afterAll(async () => {
    await servidorFotos.cerrar();
    await conPrisma(vaciarCatalogo);
  });

  afterEach(async () => {
    restaurarEntorno?.();
    restaurarEntorno = undefined;
    await conPrisma(vaciarCatalogo);
  });

  it('CAT27 — En una base vacía crea el catálogo de ejemplo', async () => {
    restaurarEntorno = fijarEntorno('test');

    const resultado = await catalogoEjemplo(['--archivo', ARCHIVO]);

    expect(resultado.limpio).toBe(true);
    expect(resultado.mensaje).toContain('3 producto(s)');
    await conPrisma(async (prisma) => {
      const productos = await prisma.producto.findMany({ orderBy: { sku: 'asc' }, include: { fotos: { orderBy: { orden: 'asc' } } } });
      expect(productos.map((p) => [p.sku, p.activo, p.fotos.length])).toEqual([
        ['SKU-EJ001', true, 2],
        ['SKU-EJ002', true, 1],
        ['SKU-EJ003', false, 0],
      ]);
      expect(productos[0]?.fotos.map((f) => f.angulo)).toEqual(['frente', 'detalle']);
      expect(productos[0]?.fotos[0]?.esPortada).toBe(true);
      const tarifas = await prisma.tarifaEstimada.findMany({ orderBy: { rangoMinCop: 'asc' } });
      expect(tarifas.map((t) => [t.departamentoId, t.ciudadId, t.rangoMinCop])).toEqual([
        ['05', '05001', 9000],
        [null, null, 18000],
      ]);
      const zonas = await prisma.zonaSinCobertura.findMany();
      expect(zonas.map((z) => [z.departamentoId, z.ciudadId, z.motivo])).toEqual([['91', null, 'Sin cobertura de transportadora']]);
    });
  });

  it('CAT27 — Con productos existentes no hace nada', async () => {
    restaurarEntorno = fijarEntorno('test');
    await conPrisma((prisma) =>
      prisma.producto.create({
        data: {
          sku: 'SKU-PREVIO',
          nombre: 'Producto previo',
          descripcionCorta: 'Ya existía',
          descripcionLarga: 'Ya existía en la base.',
          precioCop: 10000,
          activo: false,
        },
      }),
    );

    const resultado = await catalogoEjemplo(['--archivo', ARCHIVO]);

    expect(resultado.limpio).toBe(false);
    expect(resultado.mensaje).toContain('ya hay productos');
    await conPrisma(async (prisma) => {
      expect((await prisma.producto.findMany()).map((p) => p.sku)).toEqual(['SKU-PREVIO']);
      await expect(prisma.tarifaEstimada.count()).resolves.toBe(0);
      await expect(prisma.zonaSinCobertura.count()).resolves.toBe(0);
    });
  });

  it('CAT27 — En producción se niega', async () => {
    restaurarEntorno = fijarEntorno('production');

    const resultado = await catalogoEjemplo(['--archivo', ARCHIVO]);

    expect(resultado.limpio).toBe(false);
    expect(resultado.mensaje).toContain('producción');
    await conPrisma(async (prisma) => {
      await expect(prisma.producto.count()).resolves.toBe(0);
      await expect(prisma.tarifaEstimada.count()).resolves.toBe(0);
      await expect(prisma.zonaSinCobertura.count()).resolves.toBe(0);
    });
  });

  it('CAT27 — Una foto que no se descarga deja su producto inactivo con un aviso y sigue con el resto', async () => {
    restaurarEntorno = fijarEntorno('test');

    const resultado = await catalogoEjemplo(['--archivo', ARCHIVO_FOTO_ROTA]);

    expect(resultado.limpio).toBe(true);
    expect(resultado.mensaje).toContain('SKU-EJ101');
    await conPrisma(async (prisma) => {
      const productos = await prisma.producto.findMany({ orderBy: { sku: 'asc' }, include: { fotos: true } });
      expect(productos.map((p) => [p.sku, p.activo, p.fotos.length])).toEqual([
        ['SKU-EJ101', false, 0],
        ['SKU-EJ102', true, 1],
      ]);
    });
  });
});
