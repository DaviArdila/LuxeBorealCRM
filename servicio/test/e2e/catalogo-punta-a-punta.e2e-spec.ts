import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { configurarAplicacion, OPCIONES_APLICACION } from '../../src/configurar-aplicacion.js';
import { ObtenerCatalogoCompacto, ObtenerFichaProducto } from '../../src/modulos/catalogo/index.js';
import { ALMACENAMIENTO } from '../../src/modulos/medios/index.js';
import { CONFIGURACION, cargarConfiguracion } from '../../src/plataforma/config/index.js';
import { PrismaService } from '../../src/plataforma/prisma/index.js';
import { asegurarConexion, REDIS_CLIENTE, type ClienteRedis } from '../../src/plataforma/redis/index.js';
import { AlmacenamientoEnMemoria } from '../fakes/almacenamiento-en-memoria.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../soporte/infraestructura.js';
import { iniciarSesionComo } from '../soporte/sesion-e2e.js';

// Fase 13a, T8: de la API al bot. Lo que el admin crea, fotografía y activa es lo que el bot ve (CAT18).

const CSRF = { 'x-luxe-csrf': '1' } as const;
const RUTA = '/api/v1/catalogo/productos';
const SKU = 'SKU-E2E-PUNTA';

let app: NestExpressApplication | undefined;
let prisma: PrismaService | undefined;

afterEach(async () => {
  if (prisma !== undefined) await prisma.producto.deleteMany({ where: { sku: SKU } });
  if (app !== undefined) await app.close();
  app = undefined;
  prisma = undefined;
});

async function arrancar(): Promise<{ app: NestExpressApplication; servidor: Server; prisma: PrismaService }> {
  const { AppModule } = await import('../../src/app.module.js');
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba(), COLAS_TRABAJADORES: 'false' }))
    .overrideProvider(ALMACENAMIENTO)
    .useValue(new AlmacenamientoEnMemoria())
    .compile();
  const aplicacion = modulo.createNestApplication<NestExpressApplication>(OPCIONES_APLICACION);
  configurarAplicacion(aplicacion);
  await aplicacion.init();
  await asegurarConexion(aplicacion.get<ClienteRedis>(REDIS_CLIENTE));
  const bd = aplicacion.get(PrismaService);
  app = aplicacion;
  prisma = bd;
  await bd.producto.deleteMany({ where: { sku: SKU } });
  return { app: aplicacion, servidor: aplicacion.getHttpServer(), prisma: bd };
}

describe('Del back office al bot (Fase 13a, T8, e2e)', () => {
  it('CAT18 — Un producto creado, con foto y activado por la API llega al bot', async () => {
    const { app: aplicacion, servidor, prisma: bd } = await arrancar();
    const sesion = await iniciarSesionComo(servidor, bd, 'admin');
    const con = (peticion: request.Test) => peticion.set('cookie', sesion.cookie).set(CSRF);
    const compacto = aplicacion.get(ObtenerCatalogoCompacto, { strict: false });
    const ficha = aplicacion.get(ObtenerFichaProducto, { strict: false });

    // El catálogo del bot se calienta (y se guarda en caché) antes de que exista el producto.
    expect(await compacto.ejecutar()).not.toContain('Bolso de punta a punta');

    const creado = await con(request(servidor).post(RUTA)).send({
      sku: SKU,
      nombre: 'Bolso de punta a punta',
      descripcionCorta: 'Bolso de cuero',
      descripcionLarga: 'Bolso de cuero con correa ajustable.',
      precioCop: 1234500,
    });
    expect(creado.status).toBe(201);
    const id = String((creado.body as Record<string, unknown>)['id']);
    expect((creado.body as Record<string, unknown>)['activo']).toBe(false);

    const foto = await sharp({ create: { width: 100, height: 80, channels: 3, background: '#c87828' } }).jpeg().toBuffer();
    const subida = await con(request(servidor).post(`${RUTA}/${id}/fotos`)).attach('archivo', foto, { filename: 'foto.jpg', contentType: 'image/jpeg' });
    expect(subida.status).toBe(201);

    const actual = await con(request(servidor).get(`${RUTA}/${id}`));
    const activado = await con(request(servidor).patch(`${RUTA}/${id}`)).send({
      actualizado: (actual.body as Record<string, unknown>)['actualizado'],
      activo: true,
    });
    expect(activado.status).toBe(200);

    const texto = await compacto.ejecutar();
    expect(texto).toContain(`- ${id}: Bolso de punta a punta — Bolso de cuero`);
    expect(texto).not.toMatch(/1\.?234\.?500/);
    const datos = await ficha.ejecutar(id);
    expect(datos).toMatchObject({ id, sku: SKU, nombre: 'Bolso de punta a punta', tieneFotos: true });
    expect(datos.precioTexto).toMatch(/1\.234\.500/);
  });
});
