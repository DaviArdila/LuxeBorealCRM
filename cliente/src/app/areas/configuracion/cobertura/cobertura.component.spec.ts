import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideApiMismoOrigen } from '../../../nucleo/configuracion-api';
import { SesionServicio, type Usuario } from '../../../nucleo/sesion.servicio';
import { CoberturaComponent } from './cobertura.component';

const URL = '/api/v1/catalogo/cobertura';
const URL_GEO = '/api/v1/geografia/departamentos';
const ADMIN: Usuario = { id: 'u1', email: 'a@luxe.co', nombre: 'Ana', rol: 'admin' };

const DEPARTAMENTOS = [
  { id: '91', nombre: 'Amazonas' },
  { id: '27', nombre: 'Chocó' },
];

function zona(sobre: Record<string, unknown> = {}) {
  return { id: 'z1', departamento: { id: '27', nombre: 'Chocó' }, ciudad: null, motivo: 'Sin transportadora', ...sobre };
}

async function asentar(fixture: ComponentFixture<CoberturaComponent>): Promise<void> {
  await new Promise((resolver) => setTimeout(resolver));
  await fixture.whenStable();
}

async function abrir(zonas: readonly object[] = [zona()]) {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideApiMismoOrigen()],
  });
  TestBed.inject(SesionServicio).usuario.set(ADMIN);
  const control = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(CoberturaComponent);
  await asentar(fixture);
  control.expectOne((p) => p.method === 'GET' && p.url === URL).flush(zonas);
  control.expectOne((p) => p.method === 'GET' && p.url === URL_GEO).flush(DEPARTAMENTOS);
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

/** Abre el selector `campo` y pulsa la opción con ese texto del último panel (el anterior puede seguir cerrándose). */
async function elegir(fixture: ComponentFixture<CoberturaComponent>, campo: string, texto: string): Promise<void> {
  document.querySelector<HTMLElement>(`mat-select[data-campo="${campo}"] .mat-mdc-select-trigger`)!.click();
  await asentar(fixture);
  const panel = [...document.querySelectorAll('.mat-mdc-select-panel')].at(-1)!;
  [...panel.querySelectorAll<HTMLElement>('mat-option')].find((o) => o.textContent?.trim() === texto)!.click();
  await asentar(fixture);
}

async function agregarZona(fixture: ComponentFixture<CoberturaComponent>, control: HttpTestingController): Promise<void> {
  boton('Agregar zona').click();
  await asentar(fixture);
  await elegir(fixture, 'departamento', 'Amazonas');
  control.expectOne((p) => p.method === 'GET' && p.url === `${URL_GEO}/91/ciudades`).flush([{ id: '91001', nombre: 'Leticia' }]);
  await asentar(fixture);
  await elegir(fixture, 'ciudad', 'Leticia');
  escribir('motivo', 'Solo se llega en avión');
  await asentar(fixture);
  boton('Guardar').click();
  await asentar(fixture);
}

/** Los selectores de Material abren un panel en el overlay: bajo carga tardan más que el plazo por defecto. */
const TIEMPO_MAXIMO_MS = 20_000;

describe('SHL17 — Pantalla «Cobertura»', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('SHL17 — Agregar una ciudad sin cobertura', async () => {
    const { fixture, control, el } = await abrir([]);

    await agregarZona(fixture, control);

    const alta = control.expectOne((p) => p.method === 'POST' && p.url === URL);
    expect(alta.request.body).toEqual({ departamentoId: '91', ciudadId: '91001', motivo: 'Solo se llega en avión' });
    alta.flush(zona({ id: 'z9' }), { status: 201, statusText: 'x' });
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'GET' && p.url === URL)
      .flush([zona({ id: 'z9', departamento: { id: '91', nombre: 'Amazonas' }, ciudad: { id: '91001', nombre: 'Leticia' }, motivo: 'Solo se llega en avión' })]);
    await asentar(fixture);

    const fila = el.querySelector('[data-zona="z9"]')!;
    expect(fila.textContent).toContain('Amazonas / Leticia');
    expect(fila.textContent).toContain('Solo se llega en avión');
  }, TIEMPO_MAXIMO_MS);

  it('SHL17 — Una zona repetida se explica', async () => {
    const { fixture, control } = await abrir([]);

    await agregarZona(fixture, control);
    control
      .expectOne((p) => p.method === 'POST' && p.url === URL)
      .flush({ codigo: 'zona-duplicada', title: 'x', detail: 'ya existe' }, { status: 409, statusText: 'x' });
    await asentar(fixture);

    expect(document.querySelector('mat-dialog-container')!.textContent).toContain('Esa zona ya está excluida');
  }, TIEMPO_MAXIMO_MS);

  it('SHL17 — Quitar pide confirmación', async () => {
    const { fixture, control, el } = await abrir();

    el.querySelector<HTMLButtonElement>('[data-accion="quitar"]')!.click();
    await asentar(fixture);

    expect(document.querySelector('mat-dialog-container')!.textContent).toContain('Chocó (departamento entero)');
    control.expectNone((p) => p.method === 'DELETE');
    boton('Confirmar').click();
    await asentar(fixture);
    control.expectOne((p) => p.method === 'DELETE' && p.url === `${URL}/z1`).flush(null, { status: 204, statusText: 'x' });
    await asentar(fixture);
    control.expectOne((p) => p.method === 'GET' && p.url === URL).flush([]);
  });
});
