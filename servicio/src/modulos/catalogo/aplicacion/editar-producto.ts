import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import type { ProductoAdmin } from '../dominio/producto-admin.js';
import { validarProducto, type ErrorProducto } from '../dominio/validar-producto.js';
import { CACHE_CATALOGO, type CacheCatalogo } from '../puertos/cache-catalogo.js';
import { REPOSITORIO_CATALOGO_ADMIN, type RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';
import { invalidarTrasEscritura } from './invalidar-tras-escritura.js';

/** Lo que cambia una edición (CAT17): solo lo que viene, sin SKU; `actualizado` es la versión que el admin leyó. Una medida en `null` se borra. */
export interface CambiosProducto {
  readonly actualizado: Date;
  readonly nombre?: string;
  readonly descripcionCorta?: string;
  readonly descripcionLarga?: string;
  readonly precioCop?: number;
  readonly pesoGramos?: number | null;
  readonly largoMm?: number | null;
  readonly anchoMm?: number | null;
  readonly altoMm?: number | null;
  readonly activo?: boolean;
}

export type ResultadoEditarProducto =
  | { readonly ok: true; readonly producto: ProductoAdmin }
  | { readonly ok: false; readonly razon: 'inexistente' | 'modificado' | 'sin-fotos' }
  | { readonly ok: false; readonly razon: 'invalido'; readonly errores: readonly ErrorProducto[] };

/**
 * Edita, activa o desactiva un producto (CAT17): aplica los campos enviados sobre el producto actual, valida el resultado
 * completo (CAT15) y escribe solo si la versión leída sigue vigente (bloqueo optimista, D3). El SKU no se edita y activar sin
 * fotos se rechaza en el repositorio, dentro de la transacción. Tras confirmar descarta la caché del bot (CAT18). La interfaz
 * traduce `modificado` y `sin-fotos` a `409`, `invalido` a `422` e `inexistente` a `404`. Nunca escribe un texto en logs (R14).
 */
@Injectable()
export class EditarProducto {
  private readonly logger = new Logger(EditarProducto.name);

  constructor(
    @Inject(REPOSITORIO_CATALOGO_ADMIN) private readonly repositorio: RepositorioCatalogoAdmin,
    @Inject(CACHE_CATALOGO) private readonly cache: CacheCatalogo,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async ejecutar(id: string, cambios: CambiosProducto): Promise<ResultadoEditarProducto> {
    const actual = await this.repositorio.obtenerProducto(id);
    if (actual === null) return { ok: false, razon: 'inexistente' };

    const validacion = validarProducto({
      sku: actual.sku,
      nombre: cambios.nombre ?? actual.nombre,
      descripcionCorta: cambios.descripcionCorta ?? actual.descripcionCorta,
      descripcionLarga: cambios.descripcionLarga ?? actual.descripcionLarga,
      precioCop: cambios.precioCop ?? actual.precioCop,
      pesoGramos: cambios.pesoGramos === undefined ? actual.pesoGramos : cambios.pesoGramos,
      largoMm: cambios.largoMm === undefined ? actual.largoMm : cambios.largoMm,
      anchoMm: cambios.anchoMm === undefined ? actual.anchoMm : cambios.anchoMm,
      altoMm: cambios.altoMm === undefined ? actual.altoMm : cambios.altoMm,
    });
    if (!validacion.valido) return { ok: false, razon: 'invalido', errores: validacion.errores };

    const { nombre, descripcionCorta, descripcionLarga, precioCop, pesoGramos, largoMm, anchoMm, altoMm } = validacion.valor;
    const resultado = await this.repositorio.editarProducto(
      id,
      { nombre, descripcionCorta, descripcionLarga, precioCop, pesoGramos, largoMm, anchoMm, altoMm, activo: cambios.activo ?? actual.activo },
      cambios.actualizado,
      this.clock.ahora(),
    );
    if (typeof resultado === 'string') return { ok: false, razon: resultado };
    await invalidarTrasEscritura(this.cache, this.logger, resultado.id);
    return { ok: true, producto: resultado };
  }
}
