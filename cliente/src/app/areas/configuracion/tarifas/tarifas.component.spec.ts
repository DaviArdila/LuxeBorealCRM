import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideApiMismoOrigen } from '../../../nucleo/configuracion-api';
import { SesionServicio, type Usuario } from '../../../nucleo/sesion.servicio';
import { aQueCae } from './destino';
import { TarifasComponent } from './tarifas.component';

const URL = '/api/v1/catalogo/tarifas';
const URL_GEO = '/api/v1/geografia/departamentos';
const ADMIN: Usuario = { id: 'u1', email: 'a@luxe.co', nombre: 'Ana', rol: 'admin' };

const DEPARTAMENTOS = [
  { id: '05', nombre: 'Antioquia' },
  { id: '66', nombre: 'Risaralda' },
];

function tarifa(sobre: Record<string, unknown> = {}) {
  return {
    id: 't1',
    departamento: null,
    ciudad: null,
    pesoMinG: 0,
    pesoMaxG: 5000,
    rangoMinCop: 12000,
    rangoMaxCop: 18000,
    diasMin: 2,
    diasMax: 4,
    contraentregaDisponible: true,
    ...sobre,
  };
}

const ANTIOQUIA = { id: '05', nombre: 'Antioquia' };
const MEDELLIN = { id: '05001', nombre: 'Medellín' };

async function asentar(fixture: ComponentFixture<TarifasComponent>): Promise<void> {
  await new Promise((resolver) => setTimeout(resolver));
  await fixture.whenStable();
}

async function abrir(tarifas: readonly object[] = [tarifa()]) {
  TestBed.configureTestingModule({
    providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideApiMismoOrigen()],
  });
  TestBed.inject(SesionServicio).usuario.set(ADMIN);
  const control = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(TarifasComponent);
  await asentar(fixture);
  control.expectOne((p) => p.method === 'GET' && p.url === URL).flush(tarifas);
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

/** Las opciones del último panel abierto: el anterior puede seguir en el documento mientras termina de cerrarse. */
function opcionesAbiertas(): HTMLElement[] {
  const panel = [...document.querySelectorAll('.mat-mdc-select-panel')].at(-1);
  return [...(panel?.querySelectorAll<HTMLElement>('mat-option') ?? [])];
}

/** Abre el selector `campo` y pulsa la opción con ese texto (el panel se pinta en el overlay del documento). */
async function elegir(fixture: ComponentFixture<TarifasComponent>, campo: string, texto: string): Promise<void> {
  document.querySelector<HTMLElement>(`mat-select[data-campo="${campo}"] .mat-mdc-select-trigger`)!.click();
  await asentar(fixture);
  opcionesAbiertas().find((o) => o.textContent?.trim() === texto)!.click();
  await asentar(fixture);
}

const lista = (control: HttpTestingController): TestRequest => control.expectOne((p) => p.method === 'GET' && p.url === URL);

/** Los selectores de Material abren un panel en el overlay: bajo carga tardan más que el plazo por defecto. */
const TIEMPO_MAXIMO_MS = 20_000;

describe('SHL16 — Pantalla «Tarifas»', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('SHL16 — Crear una tarifa para una ciudad', async () => {
    const { fixture, control, el } = await abrir([]);

    boton('Nueva tarifa').click();
    await asentar(fixture);
    await elegir(fixture, 'alcance', 'Ciudad');
    await elegir(fixture, 'departamento', 'Risaralda');
    control.expectOne((p) => p.method === 'GET' && p.url === `${URL_GEO}/66/ciudades`).flush([{ id: '66001', nombre: 'Pereira' }]);
    await asentar(fixture);
    await elegir(fixture, 'ciudad', 'Pereira');
    escribir('peso-min', '0');
    escribir('peso-max', '5000');
    escribir('rango-min', '10000');
    escribir('rango-max', '14000');
    escribir('dias-min', '1');
    escribir('dias-max', '3');
    await asentar(fixture);
    boton('Guardar').click();
    await asentar(fixture);

    const creacion = control.expectOne((p) => p.method === 'POST' && p.url === URL);
    expect(creacion.request.body).toEqual({
      departamentoId: '66',
      ciudadId: '66001',
      pesoMinG: 0,
      pesoMaxG: 5000,
      rangoMinCop: 10000,
      rangoMaxCop: 14000,
      diasMin: 1,
      diasMax: 3,
      contraentregaDisponible: false,
    });
    creacion.flush(tarifa({ id: 't9' }), { status: 201, statusText: 'x' });
    await asentar(fixture);
    lista(control).flush([
      tarifa({
        id: 't9',
        departamento: { id: '66', nombre: 'Risaralda' },
        ciudad: { id: '66001', nombre: 'Pereira' },
        rangoMinCop: 10000,
        rangoMaxCop: 14000,
      }),
    ]);
    await asentar(fixture);

    const fila = el.querySelector('[data-tarifa="t9"]')!;
    expect(fila.textContent).toContain('Risaralda / Pereira');
    expect(fila.textContent).toContain('0 kg a 5 kg');
    expect(fila.textContent.replace(/\s/g, ' ')).toContain('$ 10.000 a $ 14.000');
  }, TIEMPO_MAXIMO_MS);

  it('SHL16 — Elegir un departamento carga sus ciudades', async () => {
    const { fixture, control } = await abrir([]);

    boton('Nueva tarifa').click();
    await asentar(fixture);
    await elegir(fixture, 'alcance', 'Ciudad');
    await elegir(fixture, 'departamento', 'Antioquia');
    control.expectOne((p) => p.method === 'GET' && p.url === `${URL_GEO}/05/ciudades`).flush([MEDELLIN, { id: '05088', nombre: 'Bello' }]);
    await asentar(fixture);

    document.querySelector<HTMLElement>('mat-select[data-campo="ciudad"] .mat-mdc-select-trigger')!.click();
    await asentar(fixture);
    expect(opcionesAbiertas().map((o) => o.textContent?.trim())).toEqual(['Medellín', 'Bello']);
  }, TIEMPO_MAXIMO_MS);

  it('SHL16 — Una franja que se solapa muestra su motivo', async () => {
    const { fixture, control, el } = await abrir();

    el.querySelector<HTMLButtonElement>('[data-accion="editar"]')!.click();
    await asentar(fixture);
    escribir('peso-min', '4000');
    await asentar(fixture);
    boton('Guardar').click();
    await asentar(fixture);
    control
      .expectOne((p) => p.method === 'PUT' && p.url === `${URL}/t1`)
      .flush(
        {
          codigo: 'tarifa-invalida',
          title: 'x',
          detail: 'pesoMinG: la franja se solapa con otra de ese destino',
          errores: [{ campo: 'pesoMinG', problema: 'valor' }],
        },
        { status: 422, statusText: 'x' },
      );
    await asentar(fixture);

    const dialogo = document.querySelector('mat-dialog-container')!;
    expect(dialogo.querySelector('[data-error="pesoMinG"]')!.textContent).toContain('se solapa con otra de ese destino');
    expect(document.querySelector<HTMLInputElement>('[data-campo="peso-min"]')!.value).toBe('4000');
  });

  it('SHL16 — Borrar dice a qué cae el destino', async () => {
    const { fixture, control, el } = await abrir([
      tarifa({ id: 't1', departamento: ANTIOQUIA }),
      tarifa({ id: 't2', departamento: ANTIOQUIA, ciudad: MEDELLIN }),
    ]);

    el.querySelector<HTMLButtonElement>('[data-tarifa="t2"] [data-accion="borrar"]')!.click();
    await asentar(fixture);

    expect(document.querySelector('mat-dialog-container')!.textContent).toContain('Medellín pasará a usar la tarifa de Antioquia.');
    boton('Confirmar').click();
    await asentar(fixture);
    control.expectOne((p) => p.method === 'DELETE' && p.url === `${URL}/t2`).flush(null, { status: 204, statusText: 'x' });
  });

  it('SHL16 — Sin tarifa nacional aparece el aviso', async () => {
    const { el } = await abrir([tarifa({ departamento: ANTIOQUIA })]);

    expect(el.querySelector('[data-aviso-nacional]')!.textContent).toContain('se cotizan como sin cobertura');
  });

  it('SHL16 — Con una tarifa nacional no aparece el aviso y la lista usa kilos y pesos', async () => {
    const { el } = await abrir([tarifa({ pesoMaxG: null, pesoMinG: 5001 })]);

    expect(el.querySelector('[data-aviso-nacional]')).toBeNull();
    const fila = el.querySelector('[data-tarifa="t1"]')!.textContent;
    expect(fila).toContain('Nacional');
    expect(fila).toContain('Desde 5,001 kg, sin tope');
    expect(fila).toContain('2 a 4 días');
  });
});

describe('SHL16 — A qué cae un destino sin su tarifa', () => {
  const t = (id: string, departamento: object | null, ciudad: object | null) =>
    tarifa({ id, departamento, ciudad }) as Parameters<typeof aQueCae>[1];

  it('SHL16 — sin otra tarifa que lo cubra, el destino queda sin cobertura', () => {
    const solo = t('a', ANTIOQUIA, null);
    expect(aQueCae([solo], solo)).toBe('Antioquia quedará sin cobertura.');
  });

  it('SHL16 — un departamento cae a la tarifa nacional', () => {
    const departamento = t('a', ANTIOQUIA, null);
    expect(aQueCae([departamento, t('n', null, null)], departamento)).toBe('Antioquia pasará a usar la tarifa nacional.');
  });
});
