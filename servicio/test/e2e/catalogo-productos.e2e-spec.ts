import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { configurarAplicacion, OPCIONES_APLICACION } from '../../src/configurar-aplicacion.js';
import { ALMACENAMIENTO } from '../../src/modulos/medios/index.js';
import { CONFIGURACION, cargarConfiguracion } from '../../src/plataforma/config/index.js';
import { PrismaService } from '../../src/plataforma/prisma/index.js';
import { asegurarConexion, REDIS_CLIENTE, type ClienteRedis } from '../../src/plataforma/redis/index.js';
import { AlmacenamientoEnMemoria } from '../fakes/almacenamiento-en-memoria.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../soporte/infraestructura.js';
import { iniciarSesionComo, type SesionDePrueba } from '../soporte/sesion-e2e.js';

// Fase 13a, T4: productos y fotos por la API, con la app completa y las guardias reales de la 11a (CAT16-CAT22, API7).

const CSRF = { 'x-luxe-csrf': '1' } as const;
const RUTA = '/api/v1/catalogo/productos';
const PREFIJO_SKU = 'SKU-E2E-';
const ID_INEXISTENTE = '0197c0de-0000-7000-8000-000000000000';

interface Contexto {
  readonly app: NestExpressApplication;
  readonly servidor: Server;
  readonly prisma: PrismaService;
  readonly almacenamiento: AlmacenamientoEnMemoria;
}

let contexto: Contexto | undefined;

async function limpiar(ctx: Contexto): Promise<void> {
  await ctx.prisma.producto.deleteMany({ where: { sku: { startsWith: PREFIJO_SKU } } });
}

afterEach(async () => {
  if (contexto !== undefined) {
    await limpiar(contexto);
    await contexto.app.close();
  }
  contexto = undefined;
});

async function arrancar(): Promise<Contexto> {
  const { AppModule } = await import('../../src/app.module.js');
  const almacenamiento = new AlmacenamientoEnMemoria();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba(), COLAS_TRABAJADORES: 'false' }))
    .overrideProvider(ALMACENAMIENTO)
    .useValue(almacenamiento)
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>(OPCIONES_APLICACION);
  configurarAplicacion(app);
  await app.init();
  await asegurarConexion(app.get<ClienteRedis>(REDIS_CLIENTE));
  contexto = { app, servidor: app.getHttpServer(), prisma: app.get(PrismaService), almacenamiento };
  await limpiar(contexto);
  return contexto;
}

function como(ctx: Contexto, sesion: SesionDePrueba) {
  const con = (peticion: request.Test) => peticion.set('cookie', sesion.cookie).set(CSRF);
  return {
    get: (ruta = '') => con(request(ctx.servidor).get(`${RUTA}${ruta}`)),
    post: (ruta: string, cuerpo: unknown) => con(request(ctx.servidor).post(`${RUTA}${ruta}`)).send(cuerpo as object),
    patch: (ruta: string, cuerpo: unknown) => con(request(ctx.servidor).patch(`${RUTA}${ruta}`)).send(cuerpo as object),
    put: (ruta: string, cuerpo: unknown) => con(request(ctx.servidor).put(`${RUTA}${ruta}`)).send(cuerpo as object),
    delete: (ruta: string) => con(request(ctx.servidor).delete(`${RUTA}${ruta}`)),
    subir: (ruta: string, archivo: Buffer, campos: Record<string, string> = {}) => {
      let peticion = con(request(ctx.servidor).post(`${RUTA}${ruta}`));
      for (const [nombre, valor] of Object.entries(campos)) peticion = peticion.field(nombre, valor);
      return peticion.attach('archivo', archivo, { filename: 'foto.jpg', contentType: 'image/jpeg' });
    },
  };
}

type Admin = ReturnType<typeof como>;

function cuerpoDe(respuesta: { readonly body: unknown }): Record<string, unknown> {
  return respuesta.body as Record<string, unknown>;
}

async function imagen(ancho = 100, alto = 80): Promise<Buffer> {
  return sharp({ create: { width: ancho, height: alto, channels: 3, background: '#c87828' } }).jpeg().toBuffer();
}

function datos(sufijo: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sku: `${PREFIJO_SKU}${sufijo}`,
    nombre: `Bolso ${sufijo}`,
    descripcionCorta: 'Bolso de cuero',
    descripcionLarga: 'Bolso de cuero con correa ajustable.',
    precioCop: 50000,
    ...extra,
  };
}

async function crearProducto(admin: Admin, sufijo: string, extra: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const respuesta = await admin.post('', datos(sufijo, extra));
  expect(respuesta.status).toBe(201);
  return cuerpoDe(respuesta);
}

async function admin(ctx: Contexto): Promise<Admin> {
  return como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'admin'));
}

describe('Permisos de productos y fotos por la API (Fase 13a, T4, e2e)', () => {
  it('CAT21 — Un asesor lee los productos', async () => {
    const ctx = await arrancar();
    const asesor = como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'asesor'));
    const creado = await crearProducto(await admin(ctx), 'P1');

    expect((await asesor.get('')).status).toBe(200);
    expect((await asesor.get(`/${String(creado['id'])}`)).status).toBe(200);
  });

  it('CAT21 — Un asesor no edita', async () => {
    const ctx = await arrancar();
    const asesor = como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'asesor'));
    const creado = await crearProducto(await admin(ctx), 'P2');
    const id = String(creado['id']);

    const respuestas = [
      await asesor.post('', datos('P2B')),
      await asesor.patch(`/${id}`, { actualizado: creado['actualizado'], precioCop: 1 }),
      await asesor.subir(`/${id}/fotos`, await imagen()),
      await asesor.patch(`/${id}/fotos/${ID_INEXISTENTE}`, { esPortada: true }),
      await asesor.put(`/${id}/fotos/orden`, { ids: [] }),
      await asesor.delete(`/${id}/fotos/${ID_INEXISTENTE}`),
    ];

    expect(respuestas.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
    expect(cuerpoDe(respuestas[0])['codigo']).toBe('rol-insuficiente');
    expect(await ctx.prisma.producto.count({ where: { sku: { startsWith: PREFIJO_SKU } } })).toBe(1);
    expect(await ctx.prisma.foto.count({ where: { productoId: id } })).toBe(0);
  });

  it('CAT21 — Sin sesión no se lee', async () => {
    const ctx = await arrancar();

    const respuesta = await request(ctx.servidor).get(RUTA);

    expect(respuesta.status).toBe(401);
    expect(cuerpoDe(respuesta)['codigo']).toBe('peticion-no-autenticada');
  });
});

describe('Crear y editar productos por la API (Fase 13a, T4, e2e)', () => {
  it('CAT16 — Un producto válido se crea inactivo', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.post('', datos('C1', { sku: `${PREFIJO_SKU.toLowerCase()}c1` }));

    expect(respuesta.status).toBe(201);
    expect(cuerpoDe(respuesta)).toMatchObject({ sku: `${PREFIJO_SKU}C1`, activo: false, totalFotos: 0, precioCop: 50000 });
    expect(typeof cuerpoDe(respuesta)['actualizado']).toBe('string');
    expect(await ctx.prisma.producto.count({ where: { sku: `${PREFIJO_SKU}C1`, activo: false } })).toBe(1);
  });

  it('CAT16 — Un SKU repetido no se crea', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    await crearProducto(a, 'C2');

    const respuesta = await a.post('', datos('C2', { sku: `${PREFIJO_SKU.toLowerCase()}c2`, nombre: 'Otro' }));

    expect(respuesta.status).toBe(409);
    expect(respuesta.type).toBe('application/problem+json');
    expect(cuerpoDe(respuesta)['codigo']).toBe('sku-duplicado');
    expect(await ctx.prisma.producto.count({ where: { sku: { startsWith: PREFIJO_SKU } } })).toBe(1);
  });

  it('CAT16 — Un producto inválido responde 422 con los errores por campo', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.post('', { sku: `${PREFIJO_SKU}C3`, descripcionCorta: 'Bolso', descripcionLarga: 'Bolso de cuero.', precioCop: -5 });

    expect(respuesta.status).toBe(422);
    expect(cuerpoDe(respuesta)['codigo']).toBe('producto-invalido');
    const campos = (cuerpoDe(respuesta)['errores'] as { campo: string }[]).map((e) => e.campo);
    expect(campos).toEqual(['nombre', 'precioCop']);
    expect(await ctx.prisma.producto.count({ where: { sku: { startsWith: PREFIJO_SKU } } })).toBe(0);
  });

  it('CAT17 — Editar el precio con la versión vigente guarda el cambio', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'E1');

    const respuesta = await a.patch(`/${String(creado['id'])}`, { actualizado: creado['actualizado'], precioCop: 62000 });

    expect(respuesta.status).toBe(200);
    expect(cuerpoDe(respuesta)['precioCop']).toBe(62000);
    expect(new Date(String(cuerpoDe(respuesta)['actualizado'])).getTime()).toBeGreaterThan(new Date(String(creado['actualizado'])).getTime());
  });

  it('CAT17 — Una versión vieja se rechaza sin pisar', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'E2');
    const ruta = `/${String(creado['id'])}`;
    expect((await a.patch(ruta, { actualizado: creado['actualizado'], nombre: 'Del primero' })).status).toBe(200);

    const respuesta = await a.patch(ruta, { actualizado: creado['actualizado'], nombre: 'Del segundo' });

    expect(respuesta.status).toBe(409);
    expect(cuerpoDe(respuesta)['codigo']).toBe('producto-modificado');
    expect((await ctx.prisma.producto.findUniqueOrThrow({ where: { id: String(creado['id']) } })).nombre).toBe('Del primero');
  });

  it('CAT17 — El SKU no se edita', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'E3');

    const respuesta = await a.patch(`/${String(creado['id'])}`, { actualizado: creado['actualizado'], sku: `${PREFIJO_SKU}OTRO`, precioCop: 1000 });

    expect(respuesta.status).toBe(400);
    expect(cuerpoDe(respuesta)['codigo']).toBe('validacion-fallida');
    const fila = await ctx.prisma.producto.findUniqueOrThrow({ where: { id: String(creado['id']) } });
    expect(fila).toMatchObject({ sku: `${PREFIJO_SKU}E3`, precioCop: 50000 });
  });

  it('CAT17 — Un producto sin fotos no se activa', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'E4');

    const respuesta = await a.patch(`/${String(creado['id'])}`, { actualizado: creado['actualizado'], activo: true });

    expect(respuesta.status).toBe(409);
    expect(cuerpoDe(respuesta)['codigo']).toBe('producto-sin-fotos');
  });

  it('CAT17 — Un producto con fotos se activa y se desactiva; un edición inválida responde 422 y un id inexistente 404', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'E5');
    const id = String(creado['id']);
    expect((await a.subir(`/${id}/fotos`, await imagen())).status).toBe(201);

    const activado = await a.patch(`/${id}`, { actualizado: creado['actualizado'], activo: true });
    expect(activado.status).toBe(200);
    expect(cuerpoDe(activado)).toMatchObject({ activo: true, totalFotos: 1 });
    const desactivado = await a.patch(`/${id}`, { actualizado: cuerpoDe(activado)['actualizado'], activo: false });
    expect(cuerpoDe(desactivado)['activo']).toBe(false);

    const invalido = await a.patch(`/${id}`, { actualizado: cuerpoDe(desactivado)['actualizado'], nombre: 'x'.repeat(30) });
    expect(invalido.status).toBe(422);
    expect(cuerpoDe(invalido)['codigo']).toBe('producto-invalido');

    const inexistente = await a.patch(`/${ID_INEXISTENTE}`, { actualizado: creado['actualizado'], precioCop: 1000 });
    expect(inexistente.status).toBe(404);
    expect(cuerpoDe(inexistente)['codigo']).toBe('producto-no-encontrado');
  });
});

describe('Listado y detalle de productos por la API (Fase 13a, T4, e2e)', () => {
  it('CAT22 — Buscar por parte del nombre sin tildes', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    await crearProducto(a, 'L1', { nombre: 'Gorra Boreal' });
    await crearProducto(a, 'L2', { nombre: 'Bolso Aurora' });

    const respuesta = await a.get('?buscar=bor%C3%A9al');

    expect(respuesta.status).toBe(200);
    expect((cuerpoDe(respuesta)['productos'] as { nombre: string }[]).map((p) => p.nombre)).toEqual(['Gorra Boreal']);
    expect(cuerpoDe(respuesta)['total']).toBe(1);
    const porSku = await a.get(`?buscar=${PREFIJO_SKU.toLowerCase()}l2`);
    expect((cuerpoDe(porSku)['productos'] as { nombre: string }[]).map((p) => p.nombre)).toEqual(['Bolso Aurora']);
  });

  it('CAT22 — Filtrar inactivos', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const activo = await crearProducto(a, 'L3');
    await crearProducto(a, 'L4');
    await a.subir(`/${String(activo['id'])}/fotos`, await imagen());
    await a.patch(`/${String(activo['id'])}`, { actualizado: activo['actualizado'], activo: true });

    const inactivos = await a.get(`?activo=false&buscar=${PREFIJO_SKU}`);
    const activos = await a.get(`?activo=true&buscar=${PREFIJO_SKU}`);

    expect((cuerpoDe(inactivos)['productos'] as { sku: string }[]).map((p) => p.sku)).toEqual([`${PREFIJO_SKU}L4`]);
    expect((cuerpoDe(activos)['productos'] as { sku: string }[]).map((p) => p.sku)).toEqual([`${PREFIJO_SKU}L3`]);
  });

  it('CAT22 — La página respeta el tamaño pedido', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    for (let i = 0; i < 30; i += 1) {
      await ctx.prisma.producto.create({
        data: { sku: `${PREFIJO_SKU}M${String(i).padStart(2, '0')}`, nombre: `Producto ${String(i).padStart(2, '0')}`, descripcionCorta: 'c', descripcionLarga: 'l', precioCop: 1000 },
      });
    }

    const pagina2 = await a.get(`?buscar=${PREFIJO_SKU}&pagina=2&tamano=25`);

    expect(pagina2.status).toBe(200);
    expect((cuerpoDe(pagina2)['productos'] as unknown[]).length).toBe(5);
    expect(cuerpoDe(pagina2)['total']).toBe(30);
    expect(((cuerpoDe(await a.get(`?buscar=${PREFIJO_SKU}`))['productos']) as unknown[]).length).toBe(25);
    expect((await a.get('?tamano=101')).status).toBe(400);
  });

  it('CAT22 — El listado trae la cantidad de fotos y la URL de la portada, y el detalle las fotos en orden', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'L5');
    const id = String(creado['id']);
    const primera = cuerpoDe(await a.subir(`/${id}/fotos`, await imagen(), { angulo: 'frente' }));
    const segunda = cuerpoDe(await a.subir(`/${id}/fotos`, await imagen()));

    const lista = await a.get(`?buscar=${PREFIJO_SKU}l5`);
    const fila = (cuerpoDe(lista)['productos'] as Record<string, unknown>[])[0];
    expect(fila).toMatchObject({ id, totalFotos: 2, urlPortada: primera['url'] });
    expect(String(primera['url'])).toContain(`productos/${id}/${String(primera['id'])}.jpg`);

    const detalle = await a.get(`/${id}`);
    expect(detalle.status).toBe(200);
    expect(cuerpoDe(detalle)['fotos']).toEqual([
      { id: primera['id'], orden: 1, esPortada: true, angulo: 'frente', url: primera['url'] },
      { id: segunda['id'], orden: 2, esPortada: false, angulo: null, url: segunda['url'] },
    ]);
  });

  it('CAT22 — Un id inexistente responde 404', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.get(`/${ID_INEXISTENTE}`);

    expect(respuesta.status).toBe(404);
    expect(cuerpoDe(respuesta)['codigo']).toBe('producto-no-encontrado');
    expect((await a.get('/no-es-un-uuid')).status).toBe(400);
  });
});

describe('Fotos de productos por la API (Fase 13a, T4, e2e)', () => {
  it('CAT19 — La primera foto queda como portada y redimensionada', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F1');

    const respuesta = await a.subir(`/${String(creado['id'])}/fotos`, await imagen(3000, 2000));

    expect(respuesta.status).toBe(201);
    expect(cuerpoDe(respuesta)).toMatchObject({ orden: 1, esPortada: true, angulo: null });
    const fila = await ctx.prisma.foto.findFirstOrThrow({ where: { productoId: String(creado['id']) } });
    const { width } = await sharp((await ctx.almacenamiento.leer(fila.claveArchivo)).contenido).metadata();
    expect(width).toBe(1600);
  });

  it('CAT19 — Un archivo que no es imagen se rechaza', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F2');

    const respuesta = await a.subir(`/${String(creado['id'])}/fotos`, Buffer.from('esto es texto aunque se llame foto.jpg'));

    expect(respuesta.status).toBe(422);
    expect(cuerpoDe(respuesta)['codigo']).toBe('foto-invalida');
    expect(await ctx.prisma.foto.count({ where: { productoId: String(creado['id']) } })).toBe(0);
  });

  it('CAT19 — Sin archivo y producto inexistente', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F3');

    const sinArchivo = await a.post(`/${String(creado['id'])}/fotos`, {});
    expect(sinArchivo.status).toBe(422);
    expect(cuerpoDe(sinArchivo)['codigo']).toBe('foto-invalida');

    const inexistente = await a.subir(`/${ID_INEXISTENTE}/fotos`, await imagen());
    expect(inexistente.status).toBe(404);
    expect(cuerpoDe(inexistente)['codigo']).toBe('producto-no-encontrado');
  });

  it('CAT19 — La séptima foto se rechaza', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F4');
    const ruta = `/${String(creado['id'])}/fotos`;
    for (let i = 0; i < 6; i += 1) expect((await a.subir(ruta, await imagen(100 + i, 80))).status).toBe(201);

    const respuesta = await a.subir(ruta, await imagen());

    expect(respuesta.status).toBe(409);
    expect(cuerpoDe(respuesta)['codigo']).toBe('limite-fotos');
  });

  it('CAT19 — Un ángulo desconocido se rechaza', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F5');

    const respuesta = await a.subir(`/${String(creado['id'])}/fotos`, await imagen(), { angulo: 'trasero' });

    expect(respuesta.status).toBe(422);
    expect(cuerpoDe(respuesta)['codigo']).toBe('foto-invalida');
    expect(String(cuerpoDe(respuesta)['detail'])).toContain('lateral_izquierdo');
    expect(await ctx.prisma.foto.count({ where: { productoId: String(creado['id']) } })).toBe(0);
  });

  it('CAT19 — Un archivo de más de 10 MB se rechaza', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'F6');

    const respuesta = await a.subir(`/${String(creado['id'])}/fotos`, Buffer.alloc(11 * 1024 * 1024, 1));

    expect(respuesta.status).toBe(413);
    expect(respuesta.type).toBe('application/problem+json');
    expect(cuerpoDe(respuesta)['codigo']).toBe('archivo-muy-grande');
    expect(await ctx.prisma.foto.count({ where: { productoId: String(creado['id']) } })).toBe(0);
  });

  it('CAT20 — Marcar otra portada deja una sola y cambiar el ángulo se guarda', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'G1');
    const ruta = `/${String(creado['id'])}/fotos`;
    const primera = cuerpoDe(await a.subir(ruta, await imagen()));
    const segunda = cuerpoDe(await a.subir(ruta, await imagen(120, 80)));

    const respuesta = await a.patch(`${ruta}/${String(segunda['id'])}`, { esPortada: true, angulo: 'detalle' });

    expect(respuesta.status).toBe(200);
    const fotos = cuerpoDe(respuesta)['fotos'] as { id: string; esPortada: boolean; angulo: string | null }[];
    expect(fotos.filter((f) => f.esPortada).map((f) => f.id)).toEqual([segunda['id']]);
    expect(fotos.find((f) => f.id === segunda['id'])?.angulo).toBe('detalle');
    expect(fotos.find((f) => f.id === primera['id'])?.esPortada).toBe(false);

    const invalido = await a.patch(`${ruta}/${String(segunda['id'])}`, { angulo: 'trasero' });
    expect(invalido.status).toBe(422);
    expect(cuerpoDe(invalido)['codigo']).toBe('foto-invalida');
    expect((await a.patch(`${ruta}/${String(segunda['id'])}`, {})).status).toBe(400);
    expect((await a.patch(`${ruta}/${ID_INEXISTENTE}`, { esPortada: true })).status).toBe(404);
  });

  it('CAT20 — Un orden que no coincide con las fotos se rechaza', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'G2');
    const ruta = `/${String(creado['id'])}/fotos`;
    const [x, y, z] = [cuerpoDe(await a.subir(ruta, await imagen())), cuerpoDe(await a.subir(ruta, await imagen(110, 80))), cuerpoDe(await a.subir(ruta, await imagen(120, 80)))];

    const rechazo = await a.put(`${ruta}/orden`, { ids: [x['id'], y['id']] });
    expect(rechazo.status).toBe(422);
    expect(cuerpoDe(rechazo)['codigo']).toBe('orden-fotos-invalido');

    const aceptado = await a.put(`${ruta}/orden`, { ids: [z['id'], x['id'], y['id']] });
    expect(aceptado.status).toBe(200);
    expect((cuerpoDe(aceptado)['fotos'] as { id: string }[]).map((f) => f.id)).toEqual([z['id'], x['id'], y['id']]);
  });

  it('CAT20 — Borrar la portada pasa la portada a la siguiente y borra el objeto', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'G3');
    const ruta = `/${String(creado['id'])}/fotos`;
    const primera = cuerpoDe(await a.subir(ruta, await imagen()));
    const segunda = cuerpoDe(await a.subir(ruta, await imagen(110, 80)));
    const clave = (await ctx.prisma.foto.findUniqueOrThrow({ where: { id: String(primera['id']) } })).claveArchivo;

    const respuesta = await a.delete(`${ruta}/${String(primera['id'])}`);

    expect(respuesta.status).toBe(204);
    expect((await ctx.prisma.foto.findUniqueOrThrow({ where: { id: String(segunda['id']) } })).esPortada).toBe(true);
    await expect(ctx.almacenamiento.leer(clave)).rejects.toThrow();
  });

  it('CAT20 — La última foto de un producto activo no se borra', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    const creado = await crearProducto(a, 'G4');
    const id = String(creado['id']);
    const foto = cuerpoDe(await a.subir(`/${id}/fotos`, await imagen()));
    await a.patch(`/${id}`, { actualizado: creado['actualizado'], activo: true });

    const respuesta = await a.delete(`/${id}/fotos/${String(foto['id'])}`);

    expect(respuesta.status).toBe(409);
    expect(cuerpoDe(respuesta)['codigo']).toBe('producto-sin-fotos');
    expect(await ctx.prisma.foto.count({ where: { productoId: id } })).toBe(1);
    expect((await a.delete(`/${id}/fotos/${ID_INEXISTENTE}`)).status).toBe(404);
  });
});
