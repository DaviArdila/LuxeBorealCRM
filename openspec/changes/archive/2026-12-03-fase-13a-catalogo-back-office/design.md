# Design: Fase 13a — Productos y fotos en el back office

## Resumen

`catalogo` gana un lado de escritura para productos y fotos con su API de admin; `medios` sigue siendo el único que habla
con el almacenamiento; el cliente gana el área `inventario` y el menú pasa a dos grupos. **No hay cambios de esquema**:
`producto` y `foto` ya tienen todo lo que el bot usa. El importador sigue vivo hasta la 13b.

```
 Cliente Angular (área inventario)
        │  cliente HTTP generado (ADR-0022)
        ▼
 interfaz/  productos.controller · fotos.controller
        │  guardias de sesión, CSRF y roles (ADR-0021)
        ▼
 aplicacion/  CrearProducto · EditarProducto · ListarProductosAdmin · SubirFoto · GestionarFotos
        │                                   │
        ▼                                   ▼
 dominio/  validar-producto (CAT15)   puertos/  RepositorioCatalogoAdmin
                                            │
 infraestructura/  repositorio-catalogo-admin-prisma
        │                                   │
        ▼                                   ▼
   PostgreSQL                         medios: ALMACENAMIENTO (MinIO)  ·  CACHE_CATALOGO (Redis)
```

## Campos que se administran

Todos existen en `schema.prisma`; ninguno se agrega.

| Campo | Columna | Regla (CAT15) | Lo usa el bot para |
|---|---|---|---|
| SKU | `producto.sku` | `SKU-` + letras, números o guiones; mayúsculas; único; inmutable | Solo interno (08b: nunca se dice) |
| Nombre | `nombre` | 1 a 24 caracteres | Catálogo compacto, ficha, pie de foto |
| Descripción corta | `descripcion_corta` | 1 a 72 caracteres | Catálogo compacto y búsqueda |
| Descripción larga | `descripcion_larga` | No vacía | Ficha |
| Precio | `precio_cop` | Entero > 0 en pesos | Ficha y pie de foto, ya formateado (R1, R2) |
| Activo | `activo` | Solo con al menos una foto | Solo los activos existen para el bot (CAT1, CAT3) |
| Peso y medidas | `peso_gramos`, `largo_mm`, `ancho_mm`, `alto_mm` | Opcionales, enteros ≥ 0 | Peso facturable de la cotización (CAT6) |
| Fotos | `foto.orden`, `es_portada`, `angulo`, `clave_archivo` | Máximo 6, una portada, ángulo del catálogo de 08b | `enviar_fotos` con portada o ángulo (CAT14) |

Quedan sin tocar: `categoria_id` (P83), `stock` y `stock_minimo` (13c), `clave_collage` y `fotos_hash` (13b decide).

## Módulos tocados y dependencias

| Módulo | Cambio | Importa (solo lo exportado) |
|---|---|---|
| `catalogo` | Escritura de productos y fotos, API de admin; el importador pasa a usar `validar-producto` | `medios` (`ALMACENAMIENTO`, `redimensionarFoto`), `usuarios` (`Roles`, `UsuarioActual`, `DocumentarRutaDeAdmin`), `plataforma/{prisma,redis,reloj,config,errores}` |
| `medios` | Exporta `redimensionarFoto` (MED6), que sale de `catalogo/aplicacion/procesar-fotos.ts` | `plataforma/config` |
| `agente`, `conversaciones` | Sin cambios: siguen leyendo con `ObtenerCatalogoCompacto`, `ObtenerFichaProducto`, `ObtenerFotosProducto` | — |
| `cliente` | Área `inventario` con «Productos»; menú en dos grupos | API generada |

## Decisiones

### D1 — La escritura vive en `catalogo`, separada de la lectura del bot

Los casos de uso nuevos usan un puerto propio, `RepositorioCatalogoAdmin` (token `REPOSITORIO_CATALOGO_ADMIN`), y no tocan
`RepositorioProducto`, que sirve al bot. Así la ficha, la búsqueda y la caché (CAT1-CAT14) no cambian y no pueden
romperse por la escritura. Alternativa descartada: un módulo `catalogo-admin` aparte, que obligaría a exportar el
modelo interno de `catalogo` para validar e invalidar la caché. El módulo del servidor sigue llamándose `catalogo`: el
nombre «Inventario» es solo del menú, y la 13c pondrá el stock en su propio módulo `inventario`.

### D2 — Una sola validación de producto (CAT15)

`dominio/validar-producto.ts` es una función pura que recibe los campos ya tipados y devuelve
`{ valido, valor } | { valido: false, errores: [{ campo, problema }] }`, igual que `validarCaso` del asistente. Las
reglas salen del `validarProductos` actual (nombre ≤ 24, descripción corta ≤ 72, SKU `SKU-…`). `validar-catalogo.ts`
deja de repetirlas y llama a la nueva función por cada fila, poniendo el número de fila; la 13b borra el importador y
con él esa llamada. Así no hay dos copias de la regla mientras conviven.

### D3 — Bloqueo optimista con `actualizado`

`producto.actualizado` no tiene `@updatedAt`: la escribe el caso de uso con el `Clock` (PLT2). Editar hace
`updateMany({ where: { id, actualizado: leido } })` en una transacción; `count = 0` con el producto existente es
`409 producto-modificado`. Es el mismo patrón que los casos del asistente (P61). Toda escritura de `producto` en esta
fase pasa por el repositorio admin, que siempre escribe `actualizado`; un test de integración lo comprueba para cada
operación (crear, editar, activar, desactivar). Las fotos no lo usan: sus operaciones son puntuales y se validan contra
el estado actual.

### D4 — Subida de fotos con `FileInterceptor` en memoria

La ruta de subida usa `FileInterceptor('archivo', { limits: { fileSize: 10 MB, files: 1 } })` de
`@nestjs/platform-express` (multer en memoria; ya es dependencia). El tamaño se corta en el interceptor (`413
archivo-muy-grande`). El tipo se comprueba por contenido: `sharp(buffer).metadata()` debe dar `jpeg`, `png` o `webp`. El
contrato documenta `multipart/form-data` con `format: binary` para que el cliente generado envíe `FormData`. La ruta
sigue bajo la guardia CSRF (encabezado propio, ADR-0021).

### D5 — Fotos: objeto primero, fila después; borrar fila primero, objeto después

Clave de objeto `productos/<productoId>/<fotoId>.jpg` (id UUID v7 generado antes de subir). Subir: redimensionar (MED6) →
`almacenamiento.guardar` → transacción que valida el límite de 6 y crea la fila (portada si es la primera). Si la
transacción falla, se borra el objeto (best effort, `warn`). Borrar: transacción que valida `producto-sin-fotos`, borra la
fila y pasa la portada a la siguiente; después se borra el objeto; si falla, queda huérfano con un `warn` (no rompe nada:
ninguna fila lo referencia).

### D6 — Invalidación de la caché después de confirmar

Cada caso de uso que escribe llama a `CACHE_CATALOGO.invalidar()` después de la transacción. Si Redis falla, se registra
`catalogo.cache-no-invalidada` (`warn`, solo el id de la operación) y se responde éxito: la base ya cambió y el TTL de
respaldo de 5 minutos (CAT4) acota el retraso (CAT18).

### D7 — Menú de dos grupos sin mover pantallas

`DefinicionArea.menu` ya admite una lista vacía. El área `asistente` pasa a titularse «Bot» y su grupo enumera, además de
sus dos pantallas, las tres de `configuracion` por su ruta (`/configuracion/horario`, `/configuracion/envios`,
`/configuracion/gasto-llm`); el área `configuracion` conserva sus rutas y su guardia de rol, con `menu: []`. Las entradas
del menú son rutas, no importaciones, así que no cruzan las fronteras de CLT9. El registro queda
`[AREA_INVENTARIO, AREA_ASISTENTE, AREA_CONFIGURACION]`. Alternativa descartada: mover las carpetas de Configuración
dentro de `asistente`, que cambia rutas y enlaces guardados sin ganar nada.

## Endpoints

Todos bajo `/api/v1`, con cookie de sesión y encabezado CSRF en las mutaciones. Errores RFC 9457.

| Método y ruta | Rol | Cuerpo | Respuesta | Errores |
|---|---|---|---|---|
| `GET /catalogo/productos` | admin, asesor | query `buscar`, `activo`, `pagina`, `tamano` | `200 { productos[], total }` | `400` |
| `GET /catalogo/productos/{id}` | admin, asesor | — | `200` producto con `fotos[]` (`id`, `orden`, `esPortada`, `angulo`, `url`) | `404 producto-no-encontrado` |
| `POST /catalogo/productos` | admin | `sku`, `nombre`, `descripcionCorta`, `descripcionLarga`, `precioCop`, `pesoGramos?`, `largoMm?`, `anchoMm?`, `altoMm?` | `201` producto | `409 sku-duplicado`, `422 producto-invalido` |
| `PATCH /catalogo/productos/{id}` | admin | campos editables + `activo?` + `actualizado` | `200` producto | `400` (campo no editable), `404`, `409 producto-modificado`, `409 producto-sin-fotos`, `422 producto-invalido` |
| `POST /catalogo/productos/{id}/fotos` | admin | multipart `archivo`, `angulo?` | `201` foto | `404`, `409 limite-fotos`, `413 archivo-muy-grande`, `422 foto-invalida` |
| `PATCH /catalogo/productos/{id}/fotos/{fotoId}` | admin | `angulo?` (o `null`), `esPortada?` (`true`) | `200` fotos | `404`, `422 foto-invalida` |
| `PUT /catalogo/productos/{id}/fotos/orden` | admin | `ids[]` | `200` fotos | `404`, `422` |
| `DELETE /catalogo/productos/{id}/fotos/{fotoId}` | admin | — | `204` | `404`, `409 producto-sin-fotos` |

## Configuración nueva

Ninguna variable de entorno nueva: los límites (6 fotos, 10 MB) son constantes de código de resiliencia, no datos del
negocio (R15 no aplica; mismo criterio que los topes del índice de casos).

## Eventos de dominio

Ninguno: la invalidación de la caché es una llamada directa al puerto, como hoy en `configuracion` (CFG5).

## Cliente

- Área `inventario` (`cliente/src/app/areas/inventario/`), icono `inventory_2`, roles `admin` y `asesor`. Ruta
  `/inventario/productos`.
- La ventana de edición reutiliza `DialogoEdicionComponent` (SHL8); la lista, `RejillaComponent`; las confirmaciones,
  `ConfirmacionComponent`. La galería de fotos es un componente nuevo de la propia área.
- El precio se muestra con `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })`;
  el cliente nunca calcula nada con él.
- Los controles de escritura se ocultan por rol en el cliente y el servidor los rechaza igual (CAT21).
- Mientras exista el importador, la pantalla muestra un aviso fijo para el admin: «Desde ahora los productos se
  administran aquí; no corras `catalogo:importar`». La 13b lo quita.

## Pruebas

| Nivel | Qué cubre |
|---|---|
| Unit | `validar-producto`, reglas de portada y orden, el importador validando con la función nueva |
| Integración (Postgres, Redis y MinIO reales) | Repositorio admin, bloqueo optimista y `actualizado` en cada escritura, subida y borrado de fotos contra MinIO |
| e2e (Supertest) | Rutas, roles, CSRF, multipart y errores RFC 9457; un producto creado, con foto y activado por la API aparece en el catálogo compacto y en la ficha del bot (CAT18) |
| Cliente (Vitest + jsdom) | SHL13-SHL15 y el SHL11 modificado con el cliente HTTP falso |

## ADR

No hace falta uno nuevo: ADR-0015 cubre que la base sea la fuente de verdad, y D7 no tiene alternativas con costo real.
