import sharp from 'sharp';

/** Lado más largo permitido tras redimensionar (MED6); nunca agranda una foto más pequeña. */
const LADO_MAX_FOTO_PX = 1600;
const CALIDAD_JPEG_FOTO = 80;

/**
 * Redimensiona una foto para que su lado más largo no pase de 1600 píxeles (sin agrandar una más pequeña) y la devuelve como
 * JPEG de calidad 80 (MED6). La usan la subida del back office (CAT19) y, mientras exista, el importador.
 */
export async function redimensionarFoto(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(LADO_MAX_FOTO_PX, LADO_MAX_FOTO_PX, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: CALIDAD_JPEG_FOTO })
    .toBuffer();
}
