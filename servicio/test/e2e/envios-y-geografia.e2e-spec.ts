import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Server } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { configurarAplicacion, OPCIONES_APLICACION } from '../../src/configurar-aplicacion.js';
import { SembrarGeografia } from '../../src/modulos/geografia/index.js';
import { CONFIGURACION, cargarConfiguracion } from '../../src/plataforma/config/index.js';
import { PrismaService } from '../../src/plataforma/prisma/index.js';
import { asegurarConexion, REDIS_CLIENTE, type ClienteRedis } from '../../src/plataforma/redis/index.js';
import { urlPostgresDePrueba, urlRedisDePrueba } from '../soporte/infraestructura.js';
import { iniciarSesionComo, type SesionDePrueba } from '../soporte/sesion-e2e.js';

// Fase 13b, T3: tarifas, cobertura y geografía por la API, con la app completa y las guardias reales de la 11a
// (CAT24, CAT25, CAT26, GEO1).

const CSRF = { 'x-luxe-csrf': '1' } as const;
const API = '/api/v1';
const ID_INEXISTENTE = '0197c0de-0000-7000-8000-000000000000';
const RUTA_DIVIPOLA = path.join(import.meta.dirname, '../../prisma/datos/divipola.json');

interface Contexto {
  readonly app: NestExpressApplication;
  readonly servidor: Server;
  readonly prisma: PrismaService;
}

let contexto: Contexto | undefined;

afterEach(async () => {
  if (contexto !== undefined) {
    await contexto.prisma.tarifaEstimada.deleteMany();
    await contexto.prisma.zonaSinCobertura.deleteMany();
    await contexto.app.close();
  }
  contexto = undefined;
});

async function arrancar(): Promise<Contexto> {
  const { AppModule } = await import('../../src/app.module.js');
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(cargarConfiguracion({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: urlPostgresDePrueba(), REDIS_URL: urlRedisDePrueba(), COLAS_TRABAJADORES: 'false' }))
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>(OPCIONES_APLICACION);
  configurarAplicacion(app);
  await app.init();
  await asegurarConexion(app.get<ClienteRedis>(REDIS_CLIENTE));
  // El catálogo DANE real (idempotente): los selectores y las tarifas trabajan con sus códigos.
  await app.get(SembrarGeografia, { strict: false }).ejecutar(await readFile(RUTA_DIVIPOLA, 'utf8'));
  const prisma = app.get(PrismaService);
  await prisma.tarifaEstimada.deleteMany();
  await prisma.zonaSinCobertura.deleteMany();
  contexto = { app, servidor: app.getHttpServer(), prisma };
  return contexto;
}

function como(ctx: Contexto, sesion: SesionDePrueba) {
  const con = (peticion: request.Test) => peticion.set('cookie', sesion.cookie).set(CSRF);
  return {
    get: (ruta: string) => con(request(ctx.servidor).get(`${API}${ruta}`)),
    post: (ruta: string, cuerpo: unknown) => con(request(ctx.servidor).post(`${API}${ruta}`)).send(cuerpo as object),
    put: (ruta: string, cuerpo: unknown) => con(request(ctx.servidor).put(`${API}${ruta}`)).send(cuerpo as object),
    delete: (ruta: string) => con(request(ctx.servidor).delete(`${API}${ruta}`)),
  };
}

type Persona = ReturnType<typeof como>;

async function admin(ctx: Contexto): Promise<Persona> {
  return como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'admin'));
}

function cuerpoDe(respuesta: { readonly body: unknown }): Record<string, unknown> {
  return respuesta.body as Record<string, unknown>;
}

function tarifa(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { pesoMinG: 0, pesoMaxG: null, rangoMinCop: 20000, rangoMaxCop: 30000, diasMin: 3, diasMax: 6, contraentregaDisponible: true, ...extra };
}

const camposDe = (respuesta: { readonly body: unknown }): string[] => (cuerpoDe(respuesta)['errores'] as { campo: string }[]).map((e) => e.campo);

describe('Permisos de tarifas y cobertura por la API (Fase 13b, T3, e2e)', () => {
  it('CAT26 — Un asesor no ve ni edita tarifas', async () => {
    const ctx = await arrancar();
    const asesor = como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'asesor'));

    const respuestas = [
      await asesor.get('/catalogo/tarifas'),
      await asesor.post('/catalogo/tarifas', tarifa()),
      await asesor.put(`/catalogo/tarifas/${ID_INEXISTENTE}`, tarifa()),
      await asesor.delete(`/catalogo/tarifas/${ID_INEXISTENTE}`),
      await asesor.get('/catalogo/cobertura'),
      await asesor.post('/catalogo/cobertura', { departamentoId: '27' }),
      await asesor.delete(`/catalogo/cobertura/${ID_INEXISTENTE}`),
    ];

    expect(respuestas.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect(cuerpoDe(respuestas[0] as { body: unknown })['codigo']).toBe('rol-insuficiente');
    expect(await ctx.prisma.tarifaEstimada.count()).toBe(0);
    expect(await ctx.prisma.zonaSinCobertura.count()).toBe(0);
  });

  it('CAT26 — Sin sesión no se lee', async () => {
    const ctx = await arrancar();

    const respuesta = await request(ctx.servidor).get(`${API}/catalogo/tarifas`);

    expect(respuesta.status).toBe(401);
    expect(cuerpoDe(respuesta)['codigo']).toBe('peticion-no-autenticada');
  });

  it('GEO1 — Un asesor no lee la geografía', async () => {
    const ctx = await arrancar();
    const asesor = como(ctx, await iniciarSesionComo(ctx.servidor, ctx.prisma, 'asesor'));

    expect((await asesor.get('/geografia/departamentos')).status).toBe(403);
    expect((await asesor.get('/geografia/departamentos/05/ciudades')).status).toBe(403);
  });
});

describe('Tarifas por la API (Fase 13b, T3, e2e)', () => {
  it('CAT24 — Una tarifa válida se crea, se reemplaza sin chocar consigo misma y se borra', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const creada = await a.post('/catalogo/tarifas', tarifa({ departamentoId: '05', ciudadId: '05001', pesoMaxG: 5000 }));
    expect(creada.status).toBe(201);
    expect(cuerpoDe(creada)).toMatchObject({ departamento: { id: '05' }, ciudad: { id: '05001' }, pesoMinG: 0, pesoMaxG: 5000, rangoMinCop: 20000, contraentregaDisponible: true });
    const id = String(cuerpoDe(creada)['id']);

    const reemplazada = await a.put(`/catalogo/tarifas/${id}`, tarifa({ departamentoId: '05', ciudadId: '05001', pesoMaxG: 5000, rangoMinCop: 25000, rangoMaxCop: 35000 }));
    expect(reemplazada.status).toBe(200);
    expect(cuerpoDe(reemplazada)).toMatchObject({ id, rangoMinCop: 25000, rangoMaxCop: 35000 });

    expect((await a.delete(`/catalogo/tarifas/${id}`)).status).toBe(204);
    expect(await ctx.prisma.tarifaEstimada.count()).toBe(0);
  });

  it('CAT24 — La lista sale en orden de especificidad', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    await a.post('/catalogo/tarifas', tarifa({ departamentoId: '76' }));
    await a.post('/catalogo/tarifas', tarifa({ departamentoId: '05', ciudadId: '05001' }));
    await a.post('/catalogo/tarifas', tarifa());

    const respuesta = await a.get('/catalogo/tarifas');

    expect(respuesta.status).toBe(200);
    const destinos = (respuesta.body as { departamento: { id: string } | null; ciudad: { id: string } | null }[]).map((t) => [t.departamento?.id ?? null, t.ciudad?.id ?? null]);
    expect(destinos).toEqual([[null, null], ['05', '05001'], ['76', null]]);
  });

  it('CAT24 — Una tarifa que se solapa responde 422 tarifa-invalida y la base no cambia', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    await a.post('/catalogo/tarifas', tarifa({ departamentoId: '08', pesoMaxG: 5000 }));

    const respuesta = await a.post('/catalogo/tarifas', tarifa({ departamentoId: '08', pesoMinG: 4000, pesoMaxG: 8000 }));

    expect(respuesta.status).toBe(422);
    expect(respuesta.type).toBe('application/problem+json');
    expect(cuerpoDe(respuesta)['codigo']).toBe('tarifa-invalida');
    expect(camposDe(respuesta)).toEqual(['pesoMinG']);
    expect(await ctx.prisma.tarifaEstimada.count()).toBe(1);
  });

  it('CAT24 — Los campos inválidos o ausentes se informan por campo y nunca copian el valor', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.post('/catalogo/tarifas', { contraentregaDisponible: true, pesoMinG: 5000, pesoMaxG: 1000, rangoMinCop: 99999991, rangoMaxCop: 10, diasMin: 1.5 });

    expect(respuesta.status).toBe(422);
    expect(cuerpoDe(respuesta)['codigo']).toBe('tarifa-invalida');
    expect(camposDe(respuesta)).toEqual(['pesoMaxG', 'rangoMaxCop', 'diasMin', 'diasMax']);
    expect(JSON.stringify(respuesta.body)).not.toContain('99999991');
  });

  it('CAT24 — Una ciudad de otro departamento responde 422 en ciudadId', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.post('/catalogo/tarifas', tarifa({ departamentoId: '05', ciudadId: '76001' }));

    expect(respuesta.status).toBe(422);
    expect(camposDe(respuesta)).toEqual(['ciudadId']);
    expect(await ctx.prisma.tarifaEstimada.count()).toBe(0);
  });

  it('CAT24 — Una tarifa inexistente responde 404 tarifa-no-encontrada y un id mal formado 400', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const reemplazo = await a.put(`/catalogo/tarifas/${ID_INEXISTENTE}`, tarifa());
    const borrado = await a.delete(`/catalogo/tarifas/${ID_INEXISTENTE}`);
    const malFormado = await a.delete('/catalogo/tarifas/no-es-un-uuid');

    expect([reemplazo.status, borrado.status, malFormado.status]).toEqual([404, 404, 400]);
    expect(cuerpoDe(reemplazo)['codigo']).toBe('tarifa-no-encontrada');
    expect(cuerpoDe(borrado)['codigo']).toBe('tarifa-no-encontrada');
    expect(cuerpoDe(malFormado)['codigo']).toBe('validacion-fallida');
  });

  it('CAT24 — Una escritura sin el encabezado CSRF se rechaza', async () => {
    const ctx = await arrancar();
    const sesion = await iniciarSesionComo(ctx.servidor, ctx.prisma, 'admin');

    const respuesta = await request(ctx.servidor).post(`${API}/catalogo/tarifas`).set('cookie', sesion.cookie).send(tarifa());

    expect(respuesta.status).toBe(403);
    expect(await ctx.prisma.tarifaEstimada.count()).toBe(0);
  });
});

describe('Cobertura por la API (Fase 13b, T3, e2e)', () => {
  it('CAT25 — Se agrega, se lista y se quita una zona', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const departamento = await a.post('/catalogo/cobertura', { departamentoId: '27', motivo: 'Sin transportadora' });
    const ciudad = await a.post('/catalogo/cobertura', { departamentoId: '91', ciudadId: '91001' });

    expect([departamento.status, ciudad.status]).toEqual([201, 201]);
    expect(cuerpoDe(departamento)).toMatchObject({ departamento: { id: '27' }, ciudad: null, motivo: 'Sin transportadora' });
    const lista = await a.get('/catalogo/cobertura');
    expect((lista.body as { departamento: { id: string } }[]).map((z) => z.departamento.id)).toEqual(['91', '27']);

    expect((await a.delete(`/catalogo/cobertura/${String(cuerpoDe(departamento)['id'])}`)).status).toBe(204);
    expect(await ctx.prisma.zonaSinCobertura.count()).toBe(1);
  });

  it('CAT25 — Una zona repetida responde 409 zona-duplicada', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);
    await a.post('/catalogo/cobertura', { departamentoId: '27' });

    const respuesta = await a.post('/catalogo/cobertura', { departamentoId: '27' });

    expect(respuesta.status).toBe(409);
    expect(respuesta.type).toBe('application/problem+json');
    expect(cuerpoDe(respuesta)['codigo']).toBe('zona-duplicada');
    expect(await ctx.prisma.zonaSinCobertura.count()).toBe(1);
  });

  it('CAT25 — Una ciudad de otro departamento, un departamento inexistente o un motivo largo responden 422 zona-invalida', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const otraCiudad = await a.post('/catalogo/cobertura', { departamentoId: '05', ciudadId: '76001' });
    const inexistente = await a.post('/catalogo/cobertura', { departamentoId: '98' });
    const motivoLargo = await a.post('/catalogo/cobertura', { departamentoId: '27', motivo: 'x'.repeat(121) });

    expect([otraCiudad.status, inexistente.status, motivoLargo.status]).toEqual([422, 422, 422]);
    expect(cuerpoDe(otraCiudad)['codigo']).toBe('zona-invalida');
    expect([camposDe(otraCiudad), camposDe(inexistente), camposDe(motivoLargo)]).toEqual([['ciudadId'], ['departamentoId'], ['motivo']]);
    expect(await ctx.prisma.zonaSinCobertura.count()).toBe(0);
  });

  it('CAT25 — Una zona inexistente responde 404 zona-no-encontrada', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.delete(`/catalogo/cobertura/${ID_INEXISTENTE}`);

    expect(respuesta.status).toBe(404);
    expect(cuerpoDe(respuesta)['codigo']).toBe('zona-no-encontrada');
  });
});

describe('Geografía por la API (Fase 13b, T3, e2e)', () => {
  it('GEO1 — Los departamentos salen ordenados por nombre', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.get('/geografia/departamentos');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('private, max-age=3600');
    const departamentos = respuesta.body as { id: string; nombre: string }[];
    expect(departamentos).toHaveLength(33);
    expect(departamentos[0]?.nombre.toLowerCase()).toBe('amazonas');
    expect(departamentos.at(-1)?.nombre.toLowerCase()).toBe('vichada');
    expect(departamentos.find((d) => d.id === '05')).toBeDefined();
  });

  it('GEO1 — Las ciudades de un departamento', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    const respuesta = await a.get('/geografia/departamentos/05/ciudades');

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['cache-control']).toBe('private, max-age=3600');
    const ciudades = respuesta.body as { id: string; nombre: string }[];
    expect(ciudades.every((c) => c.id.startsWith('05'))).toBe(true);
    expect(ciudades.map((c) => c.nombre)).toEqual([...ciudades.map((c) => c.nombre)].sort((x, y) => x.localeCompare(y, 'es')));
    expect(ciudades.some((c) => c.id === '05001' && c.nombre.toLowerCase() === 'medellín')).toBe(true);
  });

  it('GEO1 — Un departamento inexistente responde 404', async () => {
    const ctx = await arrancar();
    const a = await admin(ctx);

    // El `99` de la spec es Vichada en el DANE real: se usa `98`, que no existe, para el mismo escenario.
    const respuesta = await a.get('/geografia/departamentos/98/ciudades');

    expect(respuesta.status).toBe(404);
    expect(respuesta.type).toBe('application/problem+json');
    expect(cuerpoDe(respuesta)['codigo']).toBe('departamento-no-encontrado');
  });
});
