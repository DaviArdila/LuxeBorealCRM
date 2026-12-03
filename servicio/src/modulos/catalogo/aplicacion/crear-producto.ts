import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK } from '../../../plataforma/reloj/index.js';
import type { Clock } from '../../../plataforma/reloj/index.js';
import type { ProductoAdmin } from '../dominio/producto-admin.js';
import { validarProducto, type DatosProducto, type ErrorProducto } from '../dominio/validar-producto.js';
import { CACHE_CATALOGO, type CacheCatalogo } from '../puertos/cache-catalogo.js';
import { REPOSITORIO_CATALOGO_ADMIN, type RepositorioCatalogoAdmin } from '../puertos/repositorio-catalogo-admin.js';
import { invalidarTrasEscritura } from './invalidar-tras-escritura.js';

export type ResultadoCrearProducto =
  | { readonly ok: true; readonly producto: ProductoAdmin }
  | { readonly ok: false; readonly razon: 'sku-duplicado' }
  | { readonly ok: false; readonly razon: 'invalido'; readonly errores: readonly ErrorProducto[] };

/**
 * Crea un producto desde el back office (CAT16): lo valida con la regla única (CAT15), lo guarda inactivo y sin fotos con
 * `actualizado` del `Clock` (D3) y descarta la caché del bot (CAT18). La interfaz traduce `sku-duplicado` a
 * `409 sku-duplicado` y `invalido` a `422 producto-invalido`. Nunca escribe un texto en logs (R14).
 */
@Injectable()
export class CrearProducto {
  private readonly logger = new Logger(CrearProducto.name);

  constructor(
    @Inject(REPOSITORIO_CATALOGO_ADMIN) private readonly repositorio: RepositorioCatalogoAdmin,
    @Inject(CACHE_CATALOGO) private readonly cache: CacheCatalogo,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async ejecutar(datos: DatosProducto): Promise<ResultadoCrearProducto> {
    const validacion = validarProducto(datos);
    if (!validacion.valido) return { ok: false, razon: 'invalido', errores: validacion.errores };

    const resultado = await this.repositorio.crearProducto(validacion.valor, this.clock.ahora());
    if (resultado === 'sku-duplicado') return { ok: false, razon: 'sku-duplicado' };
    await invalidarTrasEscritura(this.cache, this.logger, resultado.id);
    return { ok: true, producto: resultado };
  }
}
