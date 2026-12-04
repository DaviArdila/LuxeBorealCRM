import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideApiMismoOrigen } from '../../../nucleo/configuracion-api';
import { SesionServicio, type Usuario } from '../../../nucleo/sesion.servicio';
import { ProductosComponent } from './productos.component';

const URL = '/api/v1/catalogo/productos';
const ADMIN: Usuario = { id: 'u1', email: 'a@luxe.co', nombre: 'Ana', rol: 'admin' };
const ASESOR: Usuario = { id: 'u2', email: 'b@luxe.co', nombre: 'Beto', rol: 'asesor' };

function resumen(sobre: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    sku: 'SKU-001',
    nombre: 'Collar Aurora',
    precioCop: 1250000,
    activo: false,
    totalFotos: 0,
    urlPortada: null,
    actualizado: '2026-12-01T10:00:00.000Z',
    ...sobre,
  };
}

function detalle(sobre: Record<string, unknown> = {}) {
  return {
    ...resumen(),
    descripcionCorta: 'Collar de plata',
    descripcionLarga: 'Collar de plata con perla.',
    pesoGramos: null,
    largoMm: null,
    anchoMm: null,
    altoMm: null,
    creado: '2026-12-01T09:00:00.000Z',
    fotos: [],
    ...sobre,
  };
}

async function asentar(fixture: ComponentFixture<ProductosComponent>): Promise<void> {
  await new Promise((resolver) => setTimeout(resolver));
  await fixture.whenStable();
}

const esperar = (ms: number): Promise<void> => new Promise((resolver) => setTimeout(resolver, ms));
const lista = (control: HttpTestingController): TestRequest => control.expectOne((p) => p.method === 'GET' && p.url === URL);

async function abrir(usuario: Usuario = ADMIN, productos: readonly object[] = [resumen()]) {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideApiMismoOrigen()],
  });
  TestBed.inject(SesionServicio).usuario.set(usuario);
  const control = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(ProductosComponent);
  await asentar(fixture);
  lista(control).flush({ productos, total: productos.length });
  await asentar(fixture);
  return { fixture, control, el: fixture.nativeElement as HTMLElement };
}

function boton(texto: string): HTMLButtonElement {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === texto)!;
}

function escribir(campo: string, texto: string): void {
  const control = document.querySelector<HTMLInputElement>(`[data-campo="${campo}"]`)!;
  control.value = texto;
  control.dispatchEvent(new Event('input'));
}

async function abrirEdicion(fixture: ComponentFixture<ProductosComponent>, control: HttpTestingController, el: HTMLElement) {
  el.querySelector<HTMLButtonElement>('[data-accion="editar"]')!.click();
  await asentar(fixture);
  control.expectOne((p) => p.method === 'GET' && p.url === `${URL}/p1`).flush(detalle());
  await asentar(fixture);
}

describe('SHL13 — Pantalla «Productos»', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('SHL13 — El admin crea un producto', async () => {
    const { fixture, control, el } = await abrir(ADMIN, []);

    boton('Nuevo producto').click();
    await asentar(fixture);
    escribir('sku', 'sku-009');
    escribir('nombre', 'Anillo Luna');
    escribir('descripcion-corta', 'Anillo de oro');
    escribir('descripcion-larga', 'Anillo de oro con zafiro.');
    escribir('precio', '890000');
    await asentar(fixture);
    boton('Guardar').click();
    await asentar(fixture);

    const creacion = control.expectOne((p) => p.method === 'POST' && p.url === URL);
    expect(creacion.request.body).toEqual({
      sku: 'sku-009',
      nombre: 'Anillo Luna',
      descripcionCorta: 'Anillo de oro',
      descripcionLarga: 'Anillo de oro con zafiro.',
      precioCop: 890000,
    });
    creacion.flush(detalle({ id: 'p9', sku: 'SKU-009', nombre: 'Anillo Luna', precioCop: 890000 }), { status: 201, statusText: 'x' });
    await asentar(fixture);
    lista(control).flush({ productos: [resumen({ id: 'p9', sku: 'SKU-009', nombre: 'Anillo Luna', precioCop: 890000 })], total: 1 });
    await asentar(fixture);

    const fila = el.querySelector('[data-producto="p9"]')!;
    expect(fila.textContent).toContain('Anillo Luna');
    expect(fila.textContent).toContain('Inactivo');
  });

  it('SHL13 — Un campo inválido muestra su motivo', async () => {
    const { fixture, control, el } = await abrir();
    await abrirEdicion(fixture, control, el);

    escribir('precio', '0');
    await asentar(fixture);
    boton('Guardar').click();
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'PATCH' && p.url === `${URL}/p1`)
      .flush(
        {
          codigo: 'producto-invalido',
          title: 'x',
          detail: 'precioCop: el precio debe ser un entero mayor que 0',
          errores: [{ campo: 'precioCop', problema: 'valor' }],
        },
        { status: 422, statusText: 'x' },
      );
    await asentar(fixture);

    const dialogo = document.querySelector('mat-dialog-container')!;
    expect(dialogo.querySelector('[data-error="precioCop"]')!.textContent).toContain('el precio debe ser un entero mayor que 0');
    expect(document.querySelector<HTMLInputElement>('[data-campo="precio"]')!.value).toBe('0');
  });

  it('SHL13 — Una edición ajena avisa y ofrece recargar', async () => {
    const { fixture, control, el } = await abrir();
    await abrirEdicion(fixture, control, el);

    escribir('nombre', 'Collar Nuevo');
    await asentar(fixture);
    boton('Guardar').click();
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'PATCH')
      .flush({ codigo: 'producto-modificado', title: 'x' }, { status: 409, statusText: 'x' });
    await asentar(fixture);

    const dialogo = document.querySelector('mat-dialog-container')!;
    expect(dialogo.textContent).toContain('Otra persona');
    boton('Recargar producto').click();
    await asentar(fixture);
    control.expectOne((p) => p.method === 'GET' && p.url === `${URL}/p1`).flush(detalle({ nombre: 'Collar de otra persona' }));
    await asentar(fixture);

    expect(document.querySelector<HTMLInputElement>('[data-campo="nombre"]')!.value).toBe('Collar de otra persona');
    expect(document.querySelector('[data-recargado]')).not.toBeNull();
    expect(document.querySelector('[data-conflicto]')).toBeNull();
  });

  it('SHL13 — Activar sin fotos explica qué falta', async () => {
    const { fixture, control, el } = await abrir();

    el.querySelector<HTMLButtonElement>('[data-accion="activar"]')!.click();
    await asentar(fixture);
    const edicion = control.expectOne((p) => p.method === 'PATCH' && p.url === `${URL}/p1`);
    expect(edicion.request.body).toEqual({ activo: true, actualizado: '2026-12-01T10:00:00.000Z' });
    edicion.flush({ codigo: 'producto-sin-fotos', title: 'x' }, { status: 409, statusText: 'x' });
    await asentar(fixture);

    expect(el.textContent).toContain('primero hay que subir una foto');
  });

  it('SHL13 — El SKU no se edita en un producto existente', async () => {
    const { fixture, control, el } = await abrir();
    await abrirEdicion(fixture, control, el);

    const sku = document.querySelector<HTMLInputElement>('[data-campo="sku"]')!;
    expect(sku.value).toBe('SKU-001');
    expect(sku.disabled).toBe(true);
  });

  it('SHL14 — La ventana de un producto existente muestra sus fotos y la de uno nuevo no', async () => {
    const { fixture, control, el } = await abrir();
    el.querySelector<HTMLButtonElement>('[data-accion="editar"]')!.click();
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'GET' && p.url === `${URL}/p1`)
      .flush(detalle({ fotos: [{ id: 'f1', orden: 1, esPortada: true, angulo: null, url: '/medios/f1.jpg' }] }));
    await asentar(fixture);

    const dialogo = document.querySelector('mat-dialog-container')!;
    expect(dialogo.querySelector('[data-foto="f1"]')!.textContent).toContain('Portada');
    boton('Cancelar').click();
    await asentar(fixture);
    boton('Confirmar').click();
    await asentar(fixture);

    boton('Nuevo producto').click();
    await asentar(fixture);
    expect(document.querySelector('app-galeria-fotos')).toBeNull();
  });

  it('SHL13 — Buscar filtra la lista', async () => {
    const { fixture, control, el } = await abrir();
    const buscador = el.querySelector<HTMLInputElement>('[data-campo="buscar"]')!;

    buscador.value = 'aurora';
    buscador.dispatchEvent(new Event('input'));
    await esperar(100);
    control.expectNone((p) => p.method === 'GET' && p.url === URL);
    await esperar(300);

    const busqueda = lista(control);
    expect(busqueda.request.params.get('buscar')).toBe('aurora');
    busqueda.flush({ productos: [resumen({ nombre: 'Collar Aurora' })], total: 1 });
    await asentar(fixture);
    expect(el.textContent).toContain('Collar Aurora');
  });

  it('SHL13 — Un asesor ve la lista sin controles de escritura', async () => {
    const { el } = await abrir(ASESOR);

    expect(el.textContent).toContain('Collar Aurora');
    expect(el.textContent).toContain('$');
    const textos = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());
    for (const prohibido of ['Nuevo producto', 'Editar', 'Activar', 'Desactivar']) expect(textos).not.toContain(prohibido);
    expect(el.querySelector('[data-accion="editar"], [data-accion="activar"], [data-accion="desactivar"]')).toBeNull();
    expect(el.textContent).not.toContain('catalogo:importar');
  });

  it('SHL13 — La lista muestra precio en pesos, fotos y estado, y el admin no ve ningún aviso del importador', async () => {
    const { el } = await abrir(ADMIN, [resumen({ activo: true, totalFotos: 3, urlPortada: '/medios/p1.jpg' })]);

    const fila = el.querySelector('[data-producto="p1"]')!;
    expect(fila.textContent).toContain('SKU-001');
    expect(fila.textContent).toMatch(/\$\s?1\.250\.000/);
    expect(fila.textContent).toContain('3');
    expect(fila.textContent).toContain('Activo');
    expect(fila.querySelector('img')!.getAttribute('src')).toBe('/medios/p1.jpg');
    expect(el.textContent).not.toContain('catalogo:importar');
    expect(el.querySelector('[data-aviso-importador]')).toBeNull();
  });
});
