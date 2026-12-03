import { REGISTRO_DE_AREAS } from './registro';

describe('D9 — El registro de áreas describe cada área con datos coherentes', () => {
  it('cada área tiene un id único', () => {
    const ids = REGISTRO_DE_AREAS.map((area) => area.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('las entradas del menú llevan a la ruta de un área registrada y no piden más roles que el área', () => {
    for (const area of REGISTRO_DE_AREAS) {
      for (const entrada of area.menu) {
        const pantallas = entrada.hijos ?? [entrada];
        for (const pantalla of [entrada, ...pantallas]) {
          for (const rol of pantalla.roles) {
            expect(area.roles).toContain(rol);
          }
        }
        // Una entrada puede llevar a la ruta de otra área (el grupo «Bot» muestra las pantallas de Configuración, D7).
        for (const pantalla of pantallas) {
          expect(REGISTRO_DE_AREAS.some((destino) => pantalla.ruta?.startsWith(`/${destino.id}/`))).toBe(true);
        }
      }
    }
  });

  it('SHL15 — El área Bot (asistente) es solo de admin, carga sus rutas en diferido y enumera sus siete entradas', async () => {
    const asistente = REGISTRO_DE_AREAS.find((area) => area.id === 'asistente');

    expect(asistente?.roles).toEqual(['admin']);
    const rutas = await asistente!.rutas();
    expect(rutas.map((ruta) => ruta.path)).toEqual(['', 'casos', 'estilo']);
    expect(asistente?.titulo).toBe('Bot');
    expect(asistente!.menu[0]?.hijos?.map((hijo) => hijo.titulo)).toEqual([
      'Casos de uso',
      'Estilo del bot',
      'Horario',
      'Envíos',
      'Tarifas',
      'Cobertura',
      'Gasto del LLM',
    ]);
    expect(REGISTRO_DE_AREAS.map((area) => area.id)).toEqual(['inventario', 'asistente', 'configuracion']);
  });

  it('SHL11 — El área Configuración es solo de admin, carga Horario, Envíos, Tarifas, Cobertura y Gasto del LLM en diferido y no tiene menú propio', async () => {
    const configuracion = REGISTRO_DE_AREAS.find((area) => area.id === 'configuracion');

    expect(configuracion?.roles).toEqual(['admin']);
    const rutas = await configuracion!.rutas();
    expect(rutas.map((ruta) => ruta.path)).toEqual(['', 'horario', 'envios', 'tarifas', 'cobertura', 'gasto-llm']);
    expect(configuracion!.menu).toEqual([]);
  });

  it('SHL13 — El área Inventario es de admin y asesor y carga «Productos» en diferido', async () => {
    const inventario = REGISTRO_DE_AREAS.find((area) => area.id === 'inventario');

    expect(inventario?.roles).toEqual(['admin', 'asesor']);
    expect(inventario?.icono).toBe('inventory_2');
    const rutas = await inventario!.rutas();
    expect(rutas.map((ruta) => ruta.path)).toEqual(['', 'productos']);
    expect(inventario!.menu[0]?.hijos?.map((hijo) => hijo.ruta)).toEqual(['/inventario/productos']);
  });
});
