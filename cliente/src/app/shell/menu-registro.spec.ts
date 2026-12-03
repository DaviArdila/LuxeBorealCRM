import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { REGISTRO_DE_AREAS } from '../areas/registro/registro';
import { provideApiMismoOrigen } from '../nucleo/configuracion-api';
import { AREAS_REGISTRADAS } from '../nucleo/areas.token';
import { SesionServicio, type Usuario } from '../nucleo/sesion.servicio';
import { ShellComponent } from './shell.component';

const ADMIN: Usuario = { id: 'u1', email: 'a@luxe.co', nombre: 'Ana', rol: 'admin' };
const ASESOR: Usuario = { id: 'u2', email: 'b@luxe.co', nombre: 'Beto', rol: 'asesor' };
const RUTAS = [
  { path: 'inventario', children: [{ path: 'productos', children: [] }] },
  { path: 'asistente', children: [{ path: 'casos', children: [] }, { path: 'estilo', children: [] }] },
  { path: 'configuracion', children: [{ path: 'horario', children: [] }, { path: 'envios', children: [] }, { path: 'gasto-llm', children: [] }] },
];

async function abrir(usuario: Usuario, url?: string) {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideRouter(RUTAS),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideApiMismoOrigen(),
      { provide: AREAS_REGISTRADAS, useValue: REGISTRO_DE_AREAS },
    ],
  });
  TestBed.inject(SesionServicio).usuario.set(usuario);
  if (url !== undefined) await TestBed.inject(Router).navigateByUrl(url);
  const fixture = TestBed.createComponent(ShellComponent);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const abrirGrupo = async (titulo: string): Promise<void> => {
    el.querySelector<HTMLElement>(`button[data-grupo="${titulo}"]`)!.click();
    await fixture.whenStable();
  };
  return { fixture, el, abrirGrupo };
}

const grupos = (el: HTMLElement): string[] => [...el.querySelectorAll('button[data-grupo]')].map((b) => b.getAttribute('data-grupo')!);
const enlaces = (el: HTMLElement): string[] => [...el.querySelectorAll('a[data-entrada]')].map((a) => a.textContent.trim());

afterEach(() => localStorage.clear());

describe('SHL15 — El menú tiene dos grupos: «Inventario» y «Bot»', () => {
  it('SHL15 — El admin ve los dos grupos con sus entradas', async () => {
    const { el, abrirGrupo } = await abrir(ADMIN);

    expect(grupos(el)).toEqual(['Inventario', 'Bot']);
    await abrirGrupo('Inventario');
    await abrirGrupo('Bot');
    expect(enlaces(el)).toEqual(['Productos', 'Casos de uso', 'Estilo del bot', 'Horario', 'Envíos', 'Tarifas', 'Cobertura', 'Gasto del LLM']);
    expect(grupos(el)).not.toContain('Asistente');
    expect(grupos(el)).not.toContain('Configuración');
  });

  it('SHL15 — Las rutas de Configuración siguen funcionando', async () => {
    const { el } = await abrir(ADMIN, '/configuracion/horario');

    expect(el.querySelector('button[data-grupo="Bot"]')!.getAttribute('aria-expanded')).toBe('true');
    const horario = el.querySelector('a[data-entrada="/configuracion/horario"]')!;
    expect(horario.textContent.trim()).toBe('Horario');
    expect(horario.getAttribute('aria-current')).toBe('page');
  });

  it('SHL15 — Un asesor solo ve «Inventario»', async () => {
    const { el, abrirGrupo } = await abrir(ASESOR);

    expect(grupos(el)).toEqual(['Inventario']);
    await abrirGrupo('Inventario');
    expect(enlaces(el)).toEqual(['Productos']);
  });

  it('SHL11 — Un asesor no ve las pantallas de configuración', async () => {
    const { el } = await abrir(ASESOR);

    expect(grupos(el)).not.toContain('Bot');
    expect(el.querySelector('a[data-entrada^="/configuracion"]')).toBeNull();
  });
});
