/**
 * Superficie pública de `modulos/medios` (D1). Nadie fuera de este módulo importa rutas internas
 * (`./puertos/almacenamiento.js`, `./infraestructura/almacenamiento-minio.js`) — regla de fronteras `sin-rutas-internas-de-modulo`.
 */
export { MediosModule } from './medios.module.js';
export {
  ALMACENAMIENTO,
  ObjetoNoEncontrado,
  type Almacenamiento,
  type ObjetoAlmacenado,
} from './puertos/almacenamiento.js';
export { redimensionarFoto } from './aplicacion/redimensionar-foto.js';
