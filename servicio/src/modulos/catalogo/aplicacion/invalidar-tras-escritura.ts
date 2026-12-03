import type { Logger } from '@nestjs/common';
import type { CacheCatalogo } from '../puertos/cache-catalogo.js';

/**
 * Descarta la caché del catálogo compacto después de confirmar una escritura de productos o fotos (CAT18, D6). Si Redis
 * falla, la base ya cambió y el TTL de respaldo (CAT4) acota el retraso: el aviso lleva solo el evento y el id de la
 * operación, nunca un texto del producto (R14).
 */
export async function invalidarTrasEscritura(cache: CacheCatalogo, logger: Logger, productoId: string): Promise<void> {
  try {
    await cache.invalidar();
  } catch {
    logger.warn({ evento: 'catalogo.cache-no-invalidada', productoId });
  }
}
