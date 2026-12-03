/** Máximo de fotos de un producto (CAT19, design.md D5): constante de resiliencia, no un dato del negocio (R15). */
export const MAX_FOTOS_PRODUCTO = 6;

/** Foto de un producto tal como la ve la administración (CAT19, CAT20); la URL la arma quien la muestra. */
export interface FotoAdmin {
  readonly id: string;
  readonly productoId: string;
  /** Posición dentro del producto, empezando en 1; la portada no depende de ella. */
  readonly orden: number;
  readonly esPortada: boolean;
  readonly angulo: string | null;
  readonly claveArchivo: string;
}
