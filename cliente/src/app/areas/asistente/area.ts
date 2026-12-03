import type { DefinicionArea } from '../../nucleo/definicion-area';

/**
 * El área «Bot» (D7): su grupo reúne todo lo que el bot usa como contexto. Las tres últimas entradas llevan a las
 * pantallas del área `configuracion` por su ruta; el menú son rutas, no importaciones, así que no cruzan fronteras.
 */
export const AREA_ASISTENTE: DefinicionArea = {
  id: 'asistente',
  titulo: 'Bot',
  icono: 'smart_toy',
  roles: ['admin'],
  menu: [
    {
      titulo: 'Bot',
      icono: 'smart_toy',
      roles: ['admin'],
      hijos: [
        { titulo: 'Casos de uso', ruta: '/asistente/casos', roles: ['admin'], icono: 'rule' },
        { titulo: 'Estilo del bot', ruta: '/asistente/estilo', roles: ['admin'], icono: 'edit_note' },
        { titulo: 'Horario', ruta: '/configuracion/horario', roles: ['admin'], icono: 'schedule' },
        { titulo: 'Envíos', ruta: '/configuracion/envios', roles: ['admin'], icono: 'local_shipping' },
        { titulo: 'Gasto del LLM', ruta: '/configuracion/gasto-llm', roles: ['admin'], icono: 'savings' },
      ],
    },
  ],
  rutas: () => import('./asistente.routes').then((modulo) => modulo.ASISTENTE_ROUTES),
};
