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

/** Una fila del listado del back office (CAT22): lo que se ve sin abrir el producto. */
export interface ProductoListado {
  readonly id: string;
  readonly sku: string;
  readonly nombre: string;
  readonly precioCop: number;
  readonly activo: boolean;
  readonly totalFotos: number;
  /** Clave de objeto de la portada, o `null` sin fotos; la URL la arma quien la muestra. */
  readonly claveFotoPortada: string | null;
  readonly actualizado: Date;
}

/** Filtros y página del listado (CAT22); `buscar` ya viene sin recortar ni normalizar. */
export interface ConsultaProductosAdmin {
  readonly buscar?: string;
  readonly activo?: boolean;
  readonly pagina: number;
  readonly tamano: number;
}
