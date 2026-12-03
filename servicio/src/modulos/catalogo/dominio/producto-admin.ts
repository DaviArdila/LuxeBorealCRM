/** Producto tal como lo ve la administración (CAT16, CAT17): todos los campos que se editan más la fecha de versión. */
export interface ProductoAdmin {
  readonly id: string;
  readonly sku: string;
  readonly nombre: string;
  readonly descripcionCorta: string;
  readonly descripcionLarga: string;
  readonly precioCop: number;
  readonly activo: boolean;
  readonly pesoGramos: number | null;
  readonly largoMm: number | null;
  readonly anchoMm: number | null;
  readonly altoMm: number | null;
  readonly totalFotos: number;
  readonly creado: Date;
  /** Versión del producto: el cliente la devuelve al editar y el bloqueo optimista la compara (CAT17, D3). */
  readonly actualizado: Date;
}
