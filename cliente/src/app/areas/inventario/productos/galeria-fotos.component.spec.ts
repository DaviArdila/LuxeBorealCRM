import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideApiMismoOrigen } from '../../../nucleo/configuracion-api';
import { GaleriaFotosComponent } from './galeria-fotos.component';
import type { FotoDeProducto } from './productos.servicio';

const URL = '/api/v1/catalogo/productos/p1';

function foto(id: string, orden: number, sobre: Partial<FotoDeProducto> = {}): FotoDeProducto {
  return { id, orden, esPortada: orden === 1, angulo: null, url: `/medios/${id}.jpg`, ...sobre };
}

const TRES = [foto('f1', 1), foto('f2', 2), foto('f3', 3)];

async function asentar(fixture: ComponentFixture<GaleriaFotosComponent>): Promise<void> {
  await new Promise((resolver) => setTimeout(resolver));
  await fixture.whenStable();
}

async function abrir(fotos: readonly FotoDeProducto[] = []) {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideApiMismoOrigen()],
  });
  const control = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(GaleriaFotosComponent);
  fixture.componentRef.setInput('productoId', 'p1');
  fixture.componentRef.setInput('fotosIniciales', fotos);
  await asentar(fixture);
  return { fixture, control, el: fixture.nativeElement as HTMLElement };
}

function imagen(nombre: string): File {
  return new File([new Uint8Array([1, 2, 3])], nombre, { type: 'image/jpeg' });
}

function soltar(el: HTMLElement, archivos: File[]): void {
  const evento = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(evento, 'dataTransfer', { value: { files: archivos } });
  el.querySelector('[data-zona-subida]')!.dispatchEvent(evento);
}

function boton(texto: string): HTMLButtonElement {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === texto)!;
}

const imagenes = (el: HTMLElement): string[] => [...el.querySelectorAll('[data-foto]')].map((f) => f.getAttribute('data-foto')!);

describe('SHL14 — Fotos del producto', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('SHL14 — Subir varias fotos a la vez', async () => {
    const { fixture, control, el } = await abrir();

    soltar(el, [imagen('a.jpg'), imagen('b.jpg'), imagen('c.jpg')]);
    await asentar(fixture);
    for (const id of ['f1', 'f2', 'f3']) {
      const subida = control.expectOne((p) => p.method === 'POST' && p.url === `${URL}/fotos`);
      control.expectNone((p) => p.method === 'POST' && p.url === `${URL}/fotos`);
      const cuerpo = subida.request.body as FormData;
      expect(cuerpo.get('archivo')).toBeInstanceOf(File);
      subida.flush(foto(id, Number(id.slice(1)), { esPortada: id === 'f1' }), { status: 201, statusText: 'x' });
      await asentar(fixture);
    }

    expect(imagenes(el)).toEqual(['f1', 'f2', 'f3']);
    expect(el.querySelector('[data-foto="f1"]')!.textContent).toContain('Portada');
    expect(el.querySelector('[data-foto="f2"]')!.textContent).not.toContain('Portada');
  });

  it('SHL14 — Una foto rechazada no detiene las demás', async () => {
    const { fixture, control, el } = await abrir();

    soltar(el, [imagen('a.jpg'), imagen('notas.txt'), imagen('c.jpg')]);
    await asentar(fixture);
    control.expectOne((p) => p.method === 'POST').flush(foto('f1', 1), { status: 201, statusText: 'x' });
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'POST')
      .flush({ codigo: 'foto-invalida', title: 'x' }, { status: 422, statusText: 'x' });
    await asentar(fixture);
    control.expectOne((p) => p.method === 'POST').flush(foto('f2', 2), { status: 201, statusText: 'x' });
    await asentar(fixture);

    expect(imagenes(el)).toEqual(['f1', 'f2']);
    const error = el.querySelector('[data-subida="notas.txt"]')!;
    expect(error.textContent).toContain('notas.txt');
    expect(error.textContent).toContain('no es una imagen válida');
    expect(el.querySelector('[data-subida="a.jpg"]')!.textContent).toContain('Lista');
  });

  it('SHL14 — Cada error de subida dice qué pasó', async () => {
    const { fixture, control, el } = await abrir();

    soltar(el, [imagen('grande.jpg'), imagen('extra.jpg')]);
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'POST')
      .flush({ codigo: 'archivo-muy-grande', title: 'x' }, { status: 413, statusText: 'x' });
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'POST')
      .flush({ codigo: 'limite-fotos', title: 'x' }, { status: 409, statusText: 'x' });
    await asentar(fixture);

    expect(el.querySelector('[data-subida="grande.jpg"]')!.textContent).toContain('10 MB');
    expect(el.querySelector('[data-subida="extra.jpg"]')!.textContent).toContain('máximo de 6 fotos');
  });

  it('SHL14 — Cambiar la portada y el orden', async () => {
    const { fixture, control, el } = await abrir(TRES);

    el.querySelector<HTMLButtonElement>('[data-foto="f2"] [data-accion="portada"]')!.click();
    await asentar(fixture);
    const portada = control.expectOne((p) => p.method === 'PATCH' && p.url === `${URL}/fotos/f2`);
    expect(portada.request.body).toEqual({ esPortada: true });
    portada.flush({ fotos: [foto('f2', 1), foto('f1', 2, { esPortada: false }), foto('f3', 3, { esPortada: false })] });
    await asentar(fixture);
    expect(imagenes(el)).toEqual(['f2', 'f1', 'f3']);
    expect(el.querySelector('[data-foto="f2"]')!.textContent).toContain('Portada');

    el.querySelector<HTMLButtonElement>('[data-foto="f2"] [data-accion="mover-despues"]')!.click();
    await asentar(fixture);
    const orden = control.expectOne((p) => p.method === 'PUT' && p.url === `${URL}/fotos/orden`);
    expect(orden.request.body).toEqual({ ids: ['f1', 'f2', 'f3'] });
    orden.flush({ fotos: [foto('f1', 1, { esPortada: false }), foto('f2', 2, { esPortada: true }), foto('f3', 3, { esPortada: false })] });
    await asentar(fixture);

    expect(imagenes(el)).toEqual(['f1', 'f2', 'f3']);
  });

  it('SHL14 — Elegir el ángulo de una foto', async () => {
    const { fixture, control, el } = await abrir(TRES);

    el.querySelector<HTMLButtonElement>('[data-foto="f3"] [data-accion="angulo"]')!.click();
    await asentar(fixture);
    document.querySelector<HTMLButtonElement>('button[data-angulo="detalle"]')!.click();
    await asentar(fixture);

    const cambio = control.expectOne((p) => p.method === 'PATCH' && p.url === `${URL}/fotos/f3`);
    expect(cambio.request.body).toEqual({ angulo: 'detalle' });
    cambio.flush({ fotos: [foto('f1', 1), foto('f2', 2), foto('f3', 3, { angulo: 'detalle' })] });
    await asentar(fixture);
    expect(el.querySelector('[data-foto="f3"] [data-accion="angulo"]')!.textContent).toContain('Detalle');
  });

  it('SHL14 — Borrar pide confirmación', async () => {
    const { fixture, control, el } = await abrir(TRES);

    el.querySelector<HTMLButtonElement>('[data-foto="f2"] [data-accion="borrar"]')!.click();
    await asentar(fixture);
    expect(document.querySelector('mat-dialog-container')).not.toBeNull();
    control.expectNone((p) => p.method === 'DELETE');

    boton('Confirmar').click();
    await asentar(fixture);
    control.expectOne((p) => p.method === 'DELETE' && p.url === `${URL}/fotos/f2`).flush(null, { status: 204, statusText: 'x' });
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'GET' && p.url === URL)
      .flush({ id: 'p1', fotos: [foto('f1', 1), foto('f3', 2, { esPortada: false })] });
    await asentar(fixture);

    expect(imagenes(el)).toEqual(['f1', 'f3']);
  });

  it('SHL14 — Cancelar el borrado no llama al servidor', async () => {
    const { fixture, control, el } = await abrir(TRES);

    el.querySelector<HTMLButtonElement>('[data-foto="f2"] [data-accion="borrar"]')!.click();
    await asentar(fixture);
    boton('Cancelar').click();
    await asentar(fixture);

    control.expectNone((p) => p.method === 'DELETE');
    expect(imagenes(el)).toEqual(['f1', 'f2', 'f3']);
  });
});
