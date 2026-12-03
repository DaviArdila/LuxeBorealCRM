# Delta for catalogo

## Purpose

Los productos y sus fotos se administran desde el back office (Fase 13a, P79, P80, P83): se crean, editan, activan y
desactivan por la API de admin. La lectura para el bot (CAT1-CAT14) no cambia: sigue leyendo de la base, con la caché
invalidada en cada escritura (CAT5). El importador sigue existiendo hasta la 13b, que lo retira. **R1/R2** siguen
intactas: el precio vive en la base y el LLM nunca lo calcula. **R14**: los logs de estas operaciones nombran ids y
conteos, nunca textos de producto.

## Nota de implementación

Cada test MUST nombrarse `"<id> — <título del escenario>"` con el título exacto de abajo. El prefijo `CAT#` continúa
desde CAT14. Las rutas son relativas a `/api/v1`. Los errores siguen RFC 9457 (ADR-0011) con el `type` indicado.

## ADDED Requirements

### Requirement: CAT15 — Una sola validación de producto

El dominio de `catalogo` MUST validar un producto con una sola función, usada por la creación, la edición y el
importador mientras exista: SKU con la forma `SKU-` seguida de letras, números o guiones (se guarda en mayúsculas);
nombre de 1 a 24 caracteres; descripción corta de 1 a 72; descripción larga no vacía; precio entero en pesos mayor que 0;
peso y medidas opcionales, enteros mayores o iguales a 0. Cada error MUST nombrar el campo y el motivo, sin repetir el
valor de los textos.

Fase que lo implementa: 13a

#### Scenario: CAT15 — Un producto válido no produce errores

- Dado un producto con SKU `SKU-0101`, nombre, descripciones, precio 45000 y sin medidas,
- Cuando se valida,
- Entonces el resultado es válido y el SKU queda en mayúsculas.

#### Scenario: CAT15 — Cada campo inválido se informa con su motivo

- Dado un producto con SKU `abc`, nombre de 30 caracteres, precio 0 y peso `-5`,
- Cuando se valida,
- Entonces el resultado trae un error por `sku`, `nombre`, `precioCop` y `pesoGramos`, cada uno con su motivo.

#### Scenario: CAT15 — El importador rechaza las mismas filas que antes

- Dado una hoja de productos con una fila de nombre de 30 caracteres,
- Cuando se valida con el importador,
- Entonces la fila se rechaza con el error de `nombre` y la importación no escribe nada (IMP10).

### Requirement: CAT16 — Crear un producto

`POST /catalogo/productos` MUST crear un producto válido (CAT15) y responder `201` con el producto y su `actualizado`. Un
producto nuevo MUST quedar **inactivo**, porque todavía no tiene fotos (CAT19). Un SKU que ya existe, activo o no, MUST
responder `409 sku-duplicado` sin escribir. Un producto inválido MUST responder `422 producto-invalido` con los errores
por campo.

Fase que lo implementa: 13a

#### Scenario: CAT16 — Un producto válido se crea inactivo

- Dado un admin con sesión y un producto válido,
- Cuando lo crea,
- Entonces la respuesta es `201`, el producto existe con `activo = false` y sin fotos.

#### Scenario: CAT16 — Un SKU repetido no se crea

- Dado un producto ya creado con `SKU-0101`,
- Cuando se crea otro con `sku-0101`,
- Entonces la respuesta es `409 sku-duplicado` y la base no cambia.

#### Scenario: CAT16 — Un producto inválido responde 422 con los errores por campo

- Dado un producto sin nombre y con precio negativo,
- Cuando se crea,
- Entonces la respuesta es `422 producto-invalido` con un error en `nombre` y otro en `precioCop`.

### Requirement: CAT17 — Editar un producto con bloqueo optimista

`PATCH /catalogo/productos/{id}` MUST aplicar los campos enviados, validar el resultado completo (CAT15) y exigir el
`actualizado` que el cliente leyó. Si el producto cambió desde entonces MUST responder `409 producto-modificado` sin
escribir. El SKU MUST NOT editarse: un cuerpo con `sku` MUST responder `400`. Activar un producto sin fotos MUST
responder `409 producto-sin-fotos`. Desactivar MUST estar permitido siempre. Un producto MUST NOT borrarse: no existe
ruta de borrado.

Fase que lo implementa: 13a

#### Scenario: CAT17 — Editar el precio con la versión vigente guarda el cambio

- Dado un producto con su `actualizado` vigente,
- Cuando el admin cambia su precio enviando ese `actualizado`,
- Entonces la respuesta trae el precio nuevo y un `actualizado` posterior.

#### Scenario: CAT17 — Una versión vieja se rechaza sin pisar

- Dado que otro admin guardó el producto después de que el primero lo leyera,
- Cuando el primero guarda con su `actualizado` viejo,
- Entonces la respuesta es `409 producto-modificado` y el producto conserva lo que guardó el otro.

#### Scenario: CAT17 — El SKU no se edita

- Dado un producto existente,
- Cuando se envía un `PATCH` con `sku`,
- Entonces la respuesta es `400` y el SKU no cambia.

#### Scenario: CAT17 — Un producto sin fotos no se activa

- Dado un producto inactivo sin fotos,
- Cuando se pide `activo = true`,
- Entonces la respuesta es `409 producto-sin-fotos` y sigue inactivo.

#### Scenario: CAT17 — Un producto con fotos se activa y se desactiva

- Dado un producto inactivo con una foto,
- Cuando se activa y luego se desactiva,
- Entonces cada respuesta refleja el `activo` pedido.

### Requirement: CAT18 — Toda escritura de productos o fotos invalida la caché del bot

Cada operación que escribe productos o fotos MUST invalidar la caché del catálogo compacto (CAT5) después de confirmar
la escritura, de modo que el siguiente turno del bot lea el estado nuevo. Si la invalidación falla, la escritura MUST
quedar confirmada y el fallo MUST registrarse como `warn` sin contenido; el TTL de respaldo (CAT4) acota el retraso.

Fase que lo implementa: 13a

#### Scenario: CAT18 — Un producto activado aparece en el catálogo compacto del siguiente turno

- Dado un catálogo compacto ya en caché sin el producto,
- Cuando el admin activa el producto,
- Entonces la siguiente lectura del catálogo compacto lo incluye.

#### Scenario: CAT18 — Un precio editado sale en la siguiente ficha

- Dado un producto activo cuya ficha ya se leyó,
- Cuando el admin cambia su precio,
- Entonces la siguiente ficha trae el precio nuevo ya formateado (CAT2).

#### Scenario: CAT18 — Si Redis falla al invalidar, la escritura queda guardada

- Dado que Redis no responde al invalidar,
- Cuando el admin guarda un producto,
- Entonces la respuesta es de éxito, el cambio está en la base y queda un `warn` sin textos del producto.

### Requirement: CAT19 — Subir una foto a un producto

`POST /catalogo/productos/{id}/fotos` (multipart, campo `archivo`, `angulo` opcional) MUST aceptar JPEG, PNG o WebP de
hasta 10 MB, comprobado por el contenido y no solo por la extensión; MUST redimensionarla y guardarla según MED6 y crear
su fila con el siguiente `orden`. La primera foto de un producto MUST quedar como portada. Un producto con 6 fotos MUST
responder `409 limite-fotos`; un archivo que no es una imagen admitida o un ángulo desconocido MUST responder
`422 foto-invalida`; un archivo de más de 10 MB MUST responder `413 archivo-muy-grande`. Si la fila no se puede guardar,
el objeto subido MUST borrarse.

Fase que lo implementa: 13a

#### Scenario: CAT19 — La primera foto queda como portada y redimensionada

- Dado un producto sin fotos y una imagen de 3000×2000,
- Cuando el admin la sube,
- Entonces la respuesta es `201`, la foto es portada y el archivo guardado mide 1600 px en su lado más largo.

#### Scenario: CAT19 — Un archivo que no es imagen se rechaza

- Dado un archivo de texto con extensión `.jpg`,
- Cuando se sube,
- Entonces la respuesta es `422 foto-invalida` y no se guarda nada.

#### Scenario: CAT19 — La séptima foto se rechaza

- Dado un producto con 6 fotos,
- Cuando se sube otra,
- Entonces la respuesta es `409 limite-fotos`.

#### Scenario: CAT19 — Un ángulo desconocido se rechaza

- Dado una subida con `angulo = trasero`,
- Cuando se procesa,
- Entonces la respuesta es `422 foto-invalida` y nombra los ángulos admitidos.

#### Scenario: CAT19 — Un archivo de más de 10 MB se rechaza

- Dado un archivo de 11 MB,
- Cuando se sube,
- Entonces la respuesta es `413 archivo-muy-grande` y no se guarda nada.

### Requirement: CAT20 — Ordenar, marcar y borrar fotos

`PATCH /catalogo/productos/{id}/fotos/{fotoId}` MUST cambiar el ángulo o marcar la portada (una sola portada por
producto); `PUT /catalogo/productos/{id}/fotos/orden` MUST guardar el orden enviado, que debe contener exactamente las
fotos del producto; `DELETE /catalogo/productos/{id}/fotos/{fotoId}` MUST borrar la fila y, después de confirmar, el
objeto del almacenamiento. Borrar la última foto de un producto activo MUST responder `409 producto-sin-fotos`. Si se
borra la portada, la siguiente en orden MUST pasar a ser portada.

Fase que lo implementa: 13a

#### Scenario: CAT20 — Marcar otra portada deja una sola

- Dado un producto con dos fotos y la primera como portada,
- Cuando se marca la segunda,
- Entonces solo la segunda es portada.

#### Scenario: CAT20 — Un orden que no coincide con las fotos se rechaza

- Dado un producto con tres fotos,
- Cuando se envía un orden con dos ids,
- Entonces la respuesta es `422` y el orden no cambia.

#### Scenario: CAT20 — Borrar la portada pasa la portada a la siguiente

- Dado un producto con tres fotos y la primera como portada,
- Cuando se borra la primera,
- Entonces la segunda es portada y el objeto borrado ya no está en el almacenamiento.

#### Scenario: CAT20 — La última foto de un producto activo no se borra

- Dado un producto activo con una sola foto,
- Cuando se pide borrarla,
- Entonces la respuesta es `409 producto-sin-fotos` y la foto sigue.

### Requirement: CAT21 — Permisos de productos y fotos

Las rutas de lectura (`GET` de productos) MUST admitir los roles `admin` y `asesor`. Toda ruta que escribe productos o
sube, cambia o borra fotos MUST admitir solo `admin`: un `asesor` MUST recibir `403` y sin sesión `401` (ADR-0021).

Fase que lo implementa: 13a

#### Scenario: CAT21 — Un asesor lee los productos

- Dado un usuario `asesor` con sesión,
- Cuando lista los productos,
- Entonces la respuesta es `200`.

#### Scenario: CAT21 — Un asesor no edita

- Dado un usuario `asesor` con sesión,
- Cuando intenta crear un producto o subir una foto,
- Entonces cada respuesta es `403` y la base no cambia.

#### Scenario: CAT21 — Sin sesión no se lee

- Dado una petición sin cookie de sesión,
- Cuando lista los productos,
- Entonces la respuesta es `401`.

### Requirement: CAT22 — Listado y búsqueda de productos para el back office

`GET /catalogo/productos` MUST listar productos activos e inactivos con SKU, nombre, precio, cantidad de fotos, URL de la
portada, `activo` y `actualizado`, paginados (`pagina`, `tamano` de 1 a 100, 25 por defecto), ordenados por nombre y
desempatados por id, con filtros opcionales `buscar` (nombre o SKU, sin distinguir mayúsculas ni tildes) y `activo`.
`GET /catalogo/productos/{id}` MUST devolver el producto con sus fotos en orden y la URL de cada una. Un id inexistente
MUST responder `404 producto-no-encontrado`.

Fase que lo implementa: 13a

#### Scenario: CAT22 — Buscar por parte del nombre sin tildes

- Dado los productos «Gorra Boreal» y «Bolso Aurora»,
- Cuando se busca `boréal`,
- Entonces la lista trae solo «Gorra Boreal».

#### Scenario: CAT22 — Filtrar inactivos

- Dado productos activos e inactivos,
- Cuando se lista con `activo = false`,
- Entonces solo vienen los inactivos.

#### Scenario: CAT22 — La página respeta el tamaño pedido

- Dado 30 productos,
- Cuando se pide la página 2 con tamaño 25,
- Entonces vienen 5 productos y el total es 30.

#### Scenario: CAT22 — Un id inexistente responde 404

- Dado un id que no es de ningún producto,
- Cuando se pide su detalle,
- Entonces la respuesta es `404 producto-no-encontrado`.
