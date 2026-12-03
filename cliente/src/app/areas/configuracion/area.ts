import type { DefinicionArea } from '../../nucleo/definicion-area';

/**
 * Conserva sus rutas y su guardia de rol (solo `admin`); sus pantallas se muestran en el grupo «Bot» del menú
 * (SHL15, D7), por eso no declara entradas propias.
 */
export const AREA_CONFIGURACION: DefinicionArea = {
  id: 'configuracion',
  titulo: 'Configuración',
  icono: 'tune',
  roles: ['admin'],
  menu: [],
  rutas: () => import('./configuracion.routes').then((modulo) => modulo.CONFIGURACION_ROUTES),
};
