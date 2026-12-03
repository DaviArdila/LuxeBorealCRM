import { Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CrearProducto } from '../../../src/modulos/catalogo/aplicacion/crear-producto.js';
import { EditarProducto } from '../../../src/modulos/catalogo/aplicacion/editar-producto.js';
import { GestionarFotos } from '../../../src/modulos/catalogo/aplicacion/gestionar-fotos.js';
import { SubirFoto } from '../../../src/modulos/catalogo/aplicacion/subir-foto.js';
import type { ProductoAdmin } from '../../../src/modulos/catalogo/dominio/producto-admin.js';
import { CacheCatalogoRedis } from '../../../src/modulos/catalogo/infraestructura/cache-catalogo-redis.js';
import { RepositorioCatalogoAdminPrisma } from '../../../src/modulos/catalogo/infraestructura/repositorio-catalogo-admin-prisma.js';
import type { CacheCatalogo } from '../../../src/modulos/catalogo/puertos/cache-catalogo.js';
import { AlmacenamientoMinio } from '../../../src/modulos/medios/infraestructura/almacenamiento-minio.js';
import { CONFIGURACION, ConfiguracionModule, cargarConfiguracion } from '../../../src/plataforma/config/index.js';
import { PrismaModule, PrismaService } from '../../../src/plataforma/prisma/index.js';
import { REDIS_CLIENTE, RedisModule } from '../../../src/plataforma/redis/index.js';
import { ClockFalso } from '../../fakes/clock-falso.js';
import {
  bucketMinioDePrueba,
  credencialesMinioDePrueba,
  urlMinioDePrueba,
  urlPostgresDePrueba,
  urlRedisDePrueba,
} from '../../soporte/infraestructura.js';

// Fase 13a, T3: subir, ordenar, marcar y borrar fotos contra Postgres, Redis y MinIO reales (CAT19, CAT20, MED6).

const PREFIJO_SKU = 'SKU-FOT-';
const AHORA = new Date('2026-12-03T16:00:00.000Z');

let modulo: TestingModule | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  if (modulo !== undefined) await modulo.get(PrismaService).producto.deleteMany({ where: { sku: { startsWith: PREFIJO_SKU } } });
  await modulo?.close();
  modulo = undefined;
});

async function imagen(ancho: number, alto: number, formato: 'jpeg' | 'png' | 'webp' = 'jpeg'): Promise<Buffer> {
  return sharp({ create: { width: ancho, height: alto, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    [formato]()
    .toBuffer();
}

async function crearContexto(cacheFalsa?: CacheCatalogo) {
  Logger.overrideLogger(false);
  const url = new URL(urlMinioDePrueba());
  const { accessKeyId, secretAccessKey } = credencialesMinioDePrueba();
  const configuracion = cargarConfiguracion({
    NODE_ENV: 'test',
    DATABASE_URL: urlPostgresDePrueba(),
    REDIS_URL: urlRedisDePrueba(),
    MINIO_ENDPOINT: url.hostname,
    MINIO_PUERTO: url.port,
    MINIO_ACCESS_KEY: accessKeyId,
    MINIO_SECRET_KEY: secretAccessKey,
    MINIO_BUCKET: bucketMinioDePrueba(),
  });
  modulo = await Test.createTestingModule({ imports: [ConfiguracionModule, PrismaModule, RedisModule] })
    .overrideProvider(CONFIGURACION)
    .useValue(configuracion)
    .compile();
  const prisma = modulo.get(PrismaService);
  const reloj = new ClockFalso(AHORA);
  const repositorio = new RepositorioCatalogoAdminPrisma(prisma);
  const almacenamiento = new AlmacenamientoMinio(configuracion);
  const cache = cacheFalsa ?? new CacheCatalogoRedis(modulo.get(REDIS_CLIENTE), reloj);
  return {
    prisma,
    reloj,
    almacenamiento,
    crear: new CrearProducto(repositorio, cache, reloj),
    editar: new EditarProducto(repositorio, cache, reloj),
    subir: new SubirFoto(repositorio, almacenamiento, cache, reloj),
    gestionar: new GestionarFotos(repositorio, almacenamiento, cache, reloj),
  };
}

type Contexto = Awaited<ReturnType<typeof crearContexto>>;

async function producto(contexto: Contexto, sufijo: string): Promise<ProductoAdmin> {
  const resultado = await contexto.crear.ejecutar({
    sku: `${PREFIJO_SKU}${sufijo}`,
    nombre: `Bolso ${sufijo}`,
    descripcionCorta: 'Bolso de cuero',
    descripcionLarga: 'Bolso de cuero con correa ajustable.',
    precioCop: 50000,
  });
  if (!resultado.ok) throw new Error(`no se creó el producto ${sufijo}`);
  return resultado.producto;
}

async function subirFotos(contexto: Contexto, productoId: string, cantidad: number) {
  const fotos = [];
  for (let i = 0; i < cantidad; i += 1) {
    const resultado = await contexto.subir.ejecutar(productoId, await imagen(100 + i, 80));
    if (!resultado.ok) throw new Error('la foto debía subirse');
    fotos.push(resultado.foto);
  }
  return fotos;
}

async function objetoExiste(contexto: Contexto, clave: string): Promise<boolean> {
  return (await fetch(await contexto.almacenamiento.obtenerUrl(clave))).status === 200;
}

describe('Subir fotos contra Postgres y MinIO (Fase 13a, T3, integración)', () => {
  it('CAT19 — La primera foto queda como portada y redimensionada', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '1');

    const resultado = await contexto.subir.ejecutar(creado.id, await imagen(3000, 2000, 'png'), 'frente');

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.foto).toMatchObject({ productoId: creado.id, orden: 1, esPortada: true, angulo: 'frente' });
    expect(resultado.foto.claveArchivo).toBe(`productos/${creado.id}/${resultado.foto.id}.jpg`);
    expect(resultado.foto.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const guardado = await contexto.almacenamiento.leer(resultado.foto.claveArchivo);
    const { width, height, format } = await sharp(guardado.contenido).metadata();
    expect({ width, height, format }).toEqual({ width: 1600, height: 1067, format: 'jpeg' });
    expect(guardado.contentType).toBe('image/jpeg');
  });

  it('CAT19 — La segunda foto no es portada y una pequeña no se agranda', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '2');
    await subirFotos(contexto, creado.id, 1);

    const resultado = await contexto.subir.ejecutar(creado.id, await imagen(800, 600, 'webp'));

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.foto).toMatchObject({ orden: 2, esPortada: false, angulo: null });
    const { width, height } = await sharp((await contexto.almacenamiento.leer(resultado.foto.claveArchivo)).contenido).metadata();
    expect({ width, height }).toEqual({ width: 800, height: 600 });
  });

  it('CAT19 — Un archivo que no es imagen se rechaza', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '3');

    const resultado = await contexto.subir.ejecutar(creado.id, Buffer.from('esto no es una imagen, aunque se llame foto.jpg'));

    expect(resultado).toMatchObject({ ok: false, razon: 'invalida' });
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(0);
  });

  it('CAT19 — Una imagen de un formato no admitido se rechaza', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '4');
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).gif().toBuffer();

    expect(await contexto.subir.ejecutar(creado.id, gif)).toMatchObject({ ok: false, razon: 'invalida' });
  });

  it('CAT19 — La séptima foto se rechaza', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '5');
    await subirFotos(contexto, creado.id, 6);

    const resultado = await contexto.subir.ejecutar(creado.id, await imagen(100, 100));

    expect(resultado).toEqual({ ok: false, razon: 'limite-fotos' });
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(6);
  });

  it('CAT19 — Dos subidas simultáneas con 5 fotos dejan una sola y borran el objeto de la otra', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '6');
    await subirFotos(contexto, creado.id, 5);
    const guardar = vi.spyOn(contexto.almacenamiento, 'guardar');
    const eliminar = vi.spyOn(contexto.almacenamiento, 'eliminar');

    const resultados = await Promise.all([
      contexto.subir.ejecutar(creado.id, await imagen(100, 100)),
      contexto.subir.ejecutar(creado.id, await imagen(110, 100)),
    ]);

    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok && r.razon === 'limite-fotos')).toHaveLength(1);
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(6);
    // El intercalado no es determinista: si una subida confirma antes de que la otra cuente las fotos, la segunda corta
    // antes de guardar el objeto. En los dos órdenes queda exactamente un objeto neto y solo se borra lo que se guardó.
    const guardadas = guardar.mock.calls.map((llamada) => llamada[0]);
    const eliminadas = eliminar.mock.calls.map((llamada) => llamada[0]);
    expect(guardadas.length - eliminadas.length).toBe(1);
    for (const clave of eliminadas) expect(guardadas).toContain(clave);
  });

  it('CAT19 — Un ángulo desconocido se rechaza y nombra los admitidos', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '7');

    const resultado = await contexto.subir.ejecutar(creado.id, await imagen(100, 100), 'trasero');

    expect(resultado).toMatchObject({ ok: false, razon: 'invalida' });
    if (resultado.ok || resultado.razon !== 'invalida') return;
    expect(resultado.motivo).toContain('lateral_izquierdo');
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(0);
  });

  it('CAT19 — Un producto inexistente no recibe fotos ni deja objetos', async () => {
    const contexto = await crearContexto();
    const guardar = vi.spyOn(contexto.almacenamiento, 'guardar');

    expect(await contexto.subir.ejecutar('0197c0de-0000-7000-8000-000000000000', await imagen(10, 10))).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.subir.ejecutar('no-es-un-uuid', await imagen(10, 10))).toEqual({ ok: false, razon: 'inexistente' });
    expect(guardar).not.toHaveBeenCalled();
  });

  it('CAT19 — Si la fila no se puede guardar, el objeto subido se borra', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '8');
    const guardar = vi.spyOn(contexto.almacenamiento, 'guardar');
    vi.spyOn(RepositorioCatalogoAdminPrisma.prototype, 'agregarFoto').mockRejectedValueOnce(new Error('base caída'));

    await expect(contexto.subir.ejecutar(creado.id, await imagen(100, 100))).rejects.toThrow('base caída');

    const clave = guardar.mock.calls[0]?.[0];
    expect(clave).toBeDefined();
    expect(await objetoExiste(contexto, clave ?? '')).toBe(false);
  });

  it('CAT18 — Subir una foto invalida la caché y un fallo de Redis no la deshace', async () => {
    const invalidar = vi.fn<() => Promise<void>>().mockRejectedValue(new Error('Redis no responde'));
    const contexto = await crearContexto({ obtenerVigente: () => Promise.resolve(null), reemplazar: () => Promise.resolve(), invalidar });
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const creado = await producto(contexto, '9');
    invalidar.mockClear();
    aviso.mockClear();

    const resultado = await contexto.subir.ejecutar(creado.id, await imagen(100, 100));

    expect(resultado.ok).toBe(true);
    expect(invalidar).toHaveBeenCalledTimes(1);
    expect(aviso).toHaveBeenCalledWith({ evento: 'catalogo.cache-no-invalidada', productoId: creado.id });
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(1);
  });
});

describe('Ordenar, marcar y borrar fotos contra Postgres y MinIO (Fase 13a, T3, integración)', () => {
  it('CAT20 — Marcar otra portada deja una sola', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '10');
    const [primera, segunda] = await subirFotos(contexto, creado.id, 2);

    const resultado = await contexto.gestionar.marcarPortada(creado.id, segunda.id);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.fotos.filter((f) => f.esPortada).map((f) => f.id)).toEqual([segunda.id]);
    expect(resultado.fotos.find((f) => f.id === primera.id)?.esPortada).toBe(false);
  });

  it('CAT20 — Cambiar el ángulo, quitarlo o pedir uno desconocido', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '11');
    const [foto] = await subirFotos(contexto, creado.id, 1);

    const con = await contexto.gestionar.cambiarAngulo(creado.id, foto.id, 'detalle');
    expect(con).toMatchObject({ ok: true, fotos: [{ angulo: 'detalle' }] });
    const sin = await contexto.gestionar.cambiarAngulo(creado.id, foto.id, null);
    expect(sin).toMatchObject({ ok: true, fotos: [{ angulo: null }] });
    expect(await contexto.gestionar.cambiarAngulo(creado.id, foto.id, 'trasero')).toMatchObject({ ok: false, razon: 'invalida' });
    expect(await contexto.gestionar.cambiarAngulo(creado.id, '0197c0de-0000-7000-8000-000000000000', 'uso')).toEqual({ ok: false, razon: 'inexistente' });
  });

  it('CAT20 — Una foto de otro producto no se toca por este', async () => {
    const contexto = await crearContexto();
    const uno = await producto(contexto, '12');
    const otro = await producto(contexto, '13');
    const [fotoAjena] = await subirFotos(contexto, otro.id, 1);

    expect(await contexto.gestionar.marcarPortada(uno.id, fotoAjena.id)).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.gestionar.cambiarAngulo(uno.id, fotoAjena.id, 'uso')).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.gestionar.borrar(uno.id, fotoAjena.id)).toEqual({ ok: false, razon: 'inexistente' });
    expect(await contexto.prisma.foto.count({ where: { productoId: otro.id } })).toBe(1);
  });

  it('CAT20 — Un orden que coincide con las fotos se guarda', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '14');
    const [a, b, c] = await subirFotos(contexto, creado.id, 3);

    const resultado = await contexto.gestionar.ordenar(creado.id, [c.id, a.id, b.id]);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.fotos.map((f) => [f.id, f.orden])).toEqual([[c.id, 1], [a.id, 2], [b.id, 3]]);
    expect(resultado.fotos.find((f) => f.id === a.id)?.esPortada).toBe(true);
  });

  it('CAT20 — Un orden que no coincide con las fotos se rechaza', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '15');
    const [a, b, c] = await subirFotos(contexto, creado.id, 3);
    const otro = await producto(contexto, '16');
    const [ajena] = await subirFotos(contexto, otro.id, 1);

    for (const ids of [[a.id, b.id], [a.id, a.id, b.id], [a.id, b.id, ajena.id], [a.id, b.id, c.id, c.id]]) {
      expect(await contexto.gestionar.ordenar(creado.id, ids)).toEqual({ ok: false, razon: 'orden-invalido' });
    }
    const fotos = await contexto.prisma.foto.findMany({ where: { productoId: creado.id }, orderBy: { orden: 'asc' } });
    expect(fotos.map((f) => f.id)).toEqual([a.id, b.id, c.id]);
  });

  it('CAT20 — Borrar la portada pasa la portada a la siguiente', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '17');
    const [primera, segunda, tercera] = await subirFotos(contexto, creado.id, 3);

    const resultado = await contexto.gestionar.borrar(creado.id, primera.id);

    expect(resultado).toEqual({ ok: true });
    const fotos = await contexto.prisma.foto.findMany({ where: { productoId: creado.id }, orderBy: { orden: 'asc' } });
    expect(fotos.map((f) => [f.id, f.esPortada])).toEqual([[segunda.id, true], [tercera.id, false]]);
    expect(await objetoExiste(contexto, primera.claveArchivo)).toBe(false);
    expect(await objetoExiste(contexto, segunda.claveArchivo)).toBe(true);
  });

  it('CAT20 — Borrar una foto que no es la portada deja la portada', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '18');
    const [primera, segunda] = await subirFotos(contexto, creado.id, 2);

    expect(await contexto.gestionar.borrar(creado.id, segunda.id)).toEqual({ ok: true });

    const fotos = await contexto.prisma.foto.findMany({ where: { productoId: creado.id } });
    expect(fotos.map((f) => [f.id, f.esPortada])).toEqual([[primera.id, true]]);
  });

  it('CAT20 — La última foto de un producto activo no se borra', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '19');
    const [foto] = await subirFotos(contexto, creado.id, 1);
    contexto.reloj.avanzar(1000);
    const activado = await contexto.editar.ejecutar(creado.id, { actualizado: creado.actualizado, activo: true });
    expect(activado.ok).toBe(true);

    const resultado = await contexto.gestionar.borrar(creado.id, foto.id);

    expect(resultado).toEqual({ ok: false, razon: 'sin-fotos' });
    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(1);
    expect(await objetoExiste(contexto, foto.claveArchivo)).toBe(true);
  });

  it('CAT20 — La última foto de un producto inactivo sí se borra', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '20');
    const [foto] = await subirFotos(contexto, creado.id, 1);

    expect(await contexto.gestionar.borrar(creado.id, foto.id)).toEqual({ ok: true });

    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(0);
    expect(await objetoExiste(contexto, foto.claveArchivo)).toBe(false);
  });

  it('CAT20 — Si el objeto no se puede borrar, la fila ya no está y queda un warn sin textos', async () => {
    const contexto = await crearContexto();
    const creado = await producto(contexto, '21');
    const [foto] = await subirFotos(contexto, creado.id, 1);
    vi.spyOn(contexto.almacenamiento, 'eliminar').mockRejectedValueOnce(new Error('MinIO caído'));
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    expect(await contexto.gestionar.borrar(creado.id, foto.id)).toEqual({ ok: true });

    expect(await contexto.prisma.foto.count({ where: { productoId: creado.id } })).toBe(0);
    expect(aviso).toHaveBeenCalledWith({ evento: 'catalogo.objeto-foto-huerfano', productoId: creado.id, claveArchivo: foto.claveArchivo });
  });

  it('CAT18 — Cada operación de fotos descarta la caché del bot', async () => {
    const invalidar = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const contexto = await crearContexto({ obtenerVigente: () => Promise.resolve(null), reemplazar: () => Promise.resolve(), invalidar });
    const creado = await producto(contexto, '22');
    const [a, b] = await subirFotos(contexto, creado.id, 2);
    invalidar.mockClear();

    await contexto.gestionar.cambiarAngulo(creado.id, a.id, 'uso');
    await contexto.gestionar.marcarPortada(creado.id, b.id);
    await contexto.gestionar.ordenar(creado.id, [b.id, a.id]);
    await contexto.gestionar.borrar(creado.id, a.id);

    expect(invalidar).toHaveBeenCalledTimes(4);
  });
});
