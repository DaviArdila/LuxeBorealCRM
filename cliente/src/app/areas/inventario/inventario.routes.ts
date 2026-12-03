import type { Routes } from '@angular/router';

export const INVENTARIO_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'productos' },
  {
    path: 'productos',
    title: 'Productos',
    loadComponent: () => import('./productos/productos.component').then((modulo) => modulo.ProductosComponent),
  },
];
