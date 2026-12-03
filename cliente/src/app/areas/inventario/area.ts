import type { DefinicionArea } from '../../nucleo/definicion-area';

export const AREA_INVENTARIO: DefinicionArea = {
  id: 'inventario',
  titulo: 'Inventario',
  icono: 'inventory_2',
  roles: ['admin', 'asesor'],
  menu: [
    {
      titulo: 'Inventario',
      icono: 'inventory_2',
      roles: ['admin', 'asesor'],
      hijos: [{ titulo: 'Productos', ruta: '/inventario/productos', roles: ['admin', 'asesor'], icono: 'diamond' }],
    },
  ],
  rutas: () => import('./inventario.routes').then((modulo) => modulo.INVENTARIO_ROUTES),
};
