# Catálogo Specification

## Purpose

Define el contrato observable de la lectura del catálogo para el resto del sistema (Fase 07 la
conecta al LLM): qué productos se listan y cómo se arma su ficha con el dinero ya formateado (R2),
cómo se invalida la caché de catálogo compacto sin depender del TTL, y cómo se calcula la cobertura
y la tarifa de envío (P4, `MODELO_DATOS.md` §4) sin que el LLM haga ningún cálculo. Desde la Fase 13a también
define la escritura de productos y fotos desde el back office (CAT15-CAT22) y, desde la 13b, la de tarifas y zonas sin
cobertura (CAT23-CAT26) y el catálogo de ejemplo para desarrollo (CAT27). El importador desde Google Sheets se retiró.

Fuera de esta spec (ver proposal, Out of Scope): la búsqueda difusa de catálogo por texto (Q1,
pospuesta a Fase 07) y el contrato de *tool* del LLM (`buscar_producto`, `obtener_ficha`,
`cotizar_envio`, Fase 07). Esta spec cubre el lado "el backend calcula y formatea" de R2; el lado
"el LLM solo cita" ya está descrito en `openspec/specs/agente/spec.md` (R2) sin delta esperado aquí.

## Nota de implementación

El título exacto de cada escenario **es** el criterio de aceptación, no un detalle de estilo. Cada
test de esta fase MUST nombrarse `"<id del requisito> — <título del escenario>"`, usando el título
exacto de los encabezados `#### Scenario:` de abajo, sin parafrasear.

## Requirements

### Requirement: CAT1 — Listado de productos activos sin precio

El sistema MUST exponer un listado de los productos activos que NUNCA incluye el precio ni ningún
otro dato de dinero, para uso del futuro `buscar_producto` (Fase 07) y de la construcción del
catálogo compacto. El listado MUST excluir los productos inactivos.

#### Scenario: El listado de productos activos no lleva precio

- Dado un catálogo con productos activos que sí tienen `precio_cop`,
- Cuando se listan los productos activos,
- Entonces ningún elemento del resultado expone el precio ni ningún valor en pesos.

#### Scenario: El listado excluye productos inactivos

- Dado un catálogo con al menos un producto activo y un producto inactivo,
- Cuando se listan los productos activos,
- Entonces el producto inactivo no aparece en el resultado.

### Requirement: CAT2 — Ficha de producto con dinero ya formateado

El sistema MUST construir la ficha de un producto con `precio_texto` como texto ya formateado,
reutilizando `formatearCop` de `compartido/dinero` sin reimplementar lógica de formateo propia (R2:
el LLM nunca calcula dinero, solo cita lo que el backend ya formateó). La ficha MUST NOT exponer el
recargo contra entrega ni su porcentaje: lo que el cliente debe saber de la contra entrega lo entrega
el caso `contra_entrega` del asistente (CAS11). La ficha MUST indicar si el producto tiene fotos.

(Previously: la ficha exponía `recargo_contraentrega_texto`, armado con
`formatearRecargoContraentrega` y el porcentaje leído de `recargo_contraentrega_pct`.)

#### Scenario: La ficha expone el precio como texto formateado

- Dado un producto activo con `precio_cop = 123456`,
- Cuando se obtiene su ficha,
- Entonces `precio_texto` es el resultado de `formatearCop(123456)`, sin ningún cálculo adicional
  sobre el valor.

#### Scenario: La ficha no expone ningún dato del recargo contra entrega

- Dado un producto activo y el parámetro `recargo_contraentrega_pct` con valor `5`,
- Cuando se obtiene la ficha del producto,
- Entonces la ficha no incluye ningún campo de recargo y ningún texto de la ficha contiene el
  símbolo de porcentaje.

#### Scenario: La ficha indica si el producto tiene fotos

- Dado un producto activo con al menos una fila en `foto`,
- Cuando se obtiene su ficha,
- Entonces `tiene_fotos` es `true`.

### Requirement: CAT3 — Rechazo de producto inactivo o inexistente

El sistema MUST rechazar la solicitud de ficha cuando el producto no existe o cuando existe pero
está inactivo (`producto.activo = false`), sin devolver ningún dato de ese producto.

#### Scenario: Ficha de un producto inactivo se rechaza

- Dado un producto con `activo = false`,
- Cuando se solicita su ficha por id o por SKU,
- Entonces el sistema devuelve un rechazo y no devuelve `precio_texto` ni ningún otro dato del
  producto.

#### Scenario: Ficha de un producto inexistente se rechaza

- Dado un id o SKU que no corresponde a ningún producto guardado,
- Cuando se solicita su ficha,
- Entonces el sistema devuelve un rechazo y no devuelve ninguna ficha.

### Requirement: CAT4 — La caché de catálogo compacto sirve la misma copia mientras la versión no cambia

El sistema MUST mantener una caché del catálogo compacto (texto id + nombre + descripción corta,
sin precios y **sin SKU**, AGT16) detrás de un puerto propio del módulo `catalogo`, implementada como
*provider* inyectable de NestJS — nunca un `let` de módulo abierto al importarse (corrige A1) ni una
dependencia directa del módulo de colas (corrige A3). Mientras la clave de versión no cambie, una
lectura MUST devolver la misma copia sin reflejar escrituras hechas fuera de la operación de
invalidación de esta fase. El texto MUST ordenarse por nombre y, a igual nombre, por id, para que el mismo
catálogo dé siempre el mismo texto byte a byte (caché de prompts del proveedor, AGT13).

(Previously: el texto compacto era «sku + nombre + descripción corta» y dos nombres iguales no tenían desempate.)

Fase que lo implementa: 02; 08b (id en lugar de SKU); `odd/tasks/latencia-bot.md` (desempate por id)

#### Scenario: Una escritura directa en producto sin pasar por la invalidación no se refleja de inmediato

- Dado un catálogo compacto ya leído una vez (una copia en caché con la versión actual),
- Cuando se guarda un producto nuevo directamente en la base de datos, sin llamar a la operación de
  invalidación,
- Entonces la siguiente lectura del catálogo compacto sigue devolviendo la copia anterior, sin el
  producto nuevo.

#### Scenario: El catálogo compacto no lleva precios y solo lista productos activos ordenados por nombre

- Dado un catálogo con productos activos e inactivos, con nombres en distinto orden alfabético,
- Cuando se obtiene el catálogo compacto,
- Entonces el texto devuelto lista solo los productos activos, ordenados por nombre, y no contiene
  ningún valor de dinero.

#### Scenario: Dos productos con el mismo nombre salen siempre en el mismo orden

- Dado dos productos activos con el mismo nombre,
- Cuando se arma el catálogo compacto en cualquier orden de entrada,
- Entonces el texto es el mismo, con los dos desempatados por id.

#### Scenario: Cada línea del catálogo compacto lleva el id del producto y no su SKU

- Dado un catálogo con productos activos que tienen id y SKU,
- Cuando se obtiene el catálogo compacto,
- Entonces cada línea empieza con el id del producto y ninguna contiene su SKU.

### Requirement: CAT5 — Invalidación de la caché de catálogo por versión, sin esperar el TTL

El sistema MUST exponer una operación explícita de invalidación que incrementa la clave de versión
compartida (Redis); la siguiente lectura del catálogo compacto, en el mismo proceso o en cualquier
otro que comparta la misma clave de versión, MUST descartar la copia en caché y recargar de
inmediato, sin esperar a que expire ningún respaldo temporal.

#### Scenario: Invalidar el catálogo incrementa la versión compartida

- Dado un valor actual de la clave de versión del catálogo,
- Cuando se llama a la operación de invalidación,
- Entonces la clave de versión queda incrementada en uno respecto al valor anterior.

#### Scenario: Invalidar el catálogo hace que la siguiente lectura vea el cambio de inmediato

- Dado un catálogo compacto ya leído una vez, y un producto nuevo guardado después de esa lectura,
- Cuando se llama a la operación de invalidación y luego se vuelve a leer el catálogo compacto,
- Entonces la lectura incluye el producto nuevo, sin esperar ningún tiempo adicional.

#### Scenario: Otro proceso que incrementa la versión compartida invalida esta copia igual

- Dado un catálogo compacto ya leído una vez por este proceso,
- Cuando otro proceso (por ejemplo, otra instancia del servicio) incrementa directamente la
  clave de versión compartida, y luego se vuelve a leer el catálogo compacto en este proceso,
- Entonces la lectura recarga desde el origen de datos en vez de devolver la copia anterior.

### Requirement: CAT6 — Cálculo de peso facturable

El sistema MUST calcular el peso facturable de una línea de producto como el mayor entre el peso
real (`cantidad × peso_gramos`) y el peso volumétrico (`cantidad × largo_mm × ancho_mm × alto_mm /
factor_volumetrico`), redondeado hacia arriba a gramos enteros. El `factor_volumetrico` MUST leerse
como parámetro del negocio (R15), nunca como constante en código. Un producto sin peso ni medidas
registradas MUST contar como 0 gramos, sin fallar el cálculo.

#### Scenario: Gana el peso volumétrico cuando el producto es voluminoso y liviano

- Dado un producto con `peso_gramos = 800`, `largo_mm = 300`, `ancho_mm = 200`, `alto_mm = 100` y
  `factor_volumetrico = 4000`,
- Cuando se calcula su peso facturable para una unidad,
- Entonces el resultado es 1.500 gramos (el volumétrico), no los 800 gramos reales.

#### Scenario: Gana el peso real cuando el producto es denso, multiplicado por la cantidad

- Dado un producto con `peso_gramos = 5000`, `largo_mm = 100`, `ancho_mm = 100`, `alto_mm = 100`,
  `factor_volumetrico = 4000` y una cantidad de 3 unidades,
- Cuando se calcula el peso facturable de esa línea,
- Entonces el resultado es 15.000 gramos.

#### Scenario: Un producto sin peso ni medidas pesa cero

- Dado un producto sin `peso_gramos`, `largo_mm`, `ancho_mm` ni `alto_mm` registrados,
- Cuando se calcula su peso facturable,
- Entonces el resultado es 0 gramos y el cálculo no falla.

### Requirement: CAT7 — La exclusión de cobertura tiene prioridad sobre cualquier tarifa

El sistema MUST comprobar primero si el destino (departamento y, si se dio, ciudad) está en
`zona_sin_cobertura`; si lo está, MUST tratarse como sin cobertura sin buscar ninguna tarifa en
`tarifa_estimada`, sin importar que exista una tarifa que en principio calzaría.

#### Scenario: Un destino en zona_sin_cobertura se trata como sin cobertura aunque exista una tarifa que calzaría

- Dado un departamento guardado en `zona_sin_cobertura` (toda la ciudad nula, es decir todo el
  departamento excluido) y también una fila en `tarifa_estimada` para ese mismo departamento,
- Cuando se cotiza el envío a ese departamento,
- Entonces el resultado es sin cobertura, y la tarifa existente no se usa.

### Requirement: CAT8 — Elección de tarifa por especificidad: ciudad exacta → departamento por defecto → nacional

Cuando el destino no está excluido, el sistema MUST elegir, entre las filas de `tarifa_estimada`
cuya franja de peso (`peso_min_g`-`peso_max_g`) contiene el peso facturable, la más específica en
este orden: la tarifa de la ciudad exacta del destino, luego la tarifa por defecto del departamento
(`ciudad_id` nulo), luego la tarifa nacional (`departamento_id` nulo). La comparación de nombres de
departamento y ciudad MUST ignorar tildes, mayúsculas y puntuación. Cuando la ciudad pedida no tiene
tarifa propia, o su tarifa propia no cubre el peso, el sistema MUST caer a la tarifa por defecto del
departamento. Cuando el departamento resuelto de otra forma no tiene tarifa pero la ciudad sí existe
como tarifa de otro departamento (ciudad-distrito registrada bajo un departamento distinto, ej.
"Cundinamarca" / "Bogotá"), el sistema MUST resolver por la ciudad. Sin ninguna tarifa que aplique,
el resultado MUST ser sin cobertura (Q2: esta especificidad se resuelve con este algoritmo
determinístico, sin restricción nueva de esquema).

#### Scenario: La ciudad exacta gana sobre la tarifa por defecto del departamento

- Dado una tarifa por defecto para "Antioquia" y una tarifa específica para "Antioquia" / "Medellín"
  que cubren el mismo peso,
- Cuando se cotiza el envío a "Antioquia" / "Medellín" con ese peso,
- Entonces se elige la tarifa específica de "Medellín", ignorando tildes y mayúsculas en la entrada.

#### Scenario: Una ciudad sin tarifa propia cae a la tarifa por defecto de su departamento

- Dado una tarifa por defecto para "Antioquia" y ninguna tarifa específica para "Rionegro",
- Cuando se cotiza el envío a "Antioquia" / "Rionegro",
- Entonces se elige la tarifa por defecto del departamento.

#### Scenario: Una ciudad con tarifa propia que no cubre el peso cae a la tarifa del departamento

- Dado una tarifa específica para "Medellín" cuya franja de peso no cubre el peso facturable pedido,
  y una tarifa por defecto de "Antioquia" que sí lo cubre,
- Cuando se cotiza el envío a "Antioquia" / "Medellín" con ese peso,
- Entonces se elige la tarifa por defecto del departamento, no la de la ciudad.

#### Scenario: Una ciudad-distrito registrada bajo otro departamento se resuelve por la ciudad

- Dado una tarifa por defecto guardada para el departamento "Bogotá D.C." y ninguna tarifa para
  "Cundinamarca",
- Cuando se cotiza el envío a "Cundinamarca" / "Bogotá",
- Entonces se elige la tarifa de "Bogotá D.C.", resuelta por el nombre de la ciudad.

#### Scenario: Se elige la franja de peso que contiene el peso facturable

- Dadas dos tarifas del mismo departamento, una para pesos de 0 a 5.000 gramos y otra para pesos de
  5.001 a 50.000 gramos,
- Cuando se cotiza el envío con un peso facturable de 5.001 gramos,
- Entonces se elige la tarifa de la franja pesada, no la liviana.

#### Scenario: Sin ninguna tarifa que aplique, el resultado es sin cobertura

- Dado un departamento sin ninguna fila de `tarifa_estimada` que lo cubra, ni tarifa nacional
  configurada,
- Cuando se cotiza el envío a ese departamento,
- Entonces el resultado es sin cobertura.

### Requirement: CAT9 — Registro de evento fuera de cobertura

Cuando la cotización de envío resulta sin cobertura, ya sea por exclusión (CAT7) o por ausencia de
tarifa que aplique (CAT8), el sistema MUST registrar una fila en `evento_fuera_cobertura` con el
producto (si se conoce), el departamento y la ciudad tal como los escribió el cliente, y MUST NOT
ofrecer ningún rango de precio ni de días.

#### Scenario: Sin cobertura por ausencia de tarifa se registra el evento con el producto y el destino

- Dado un producto activo y un departamento sin ninguna tarifa que aplique,
- Cuando se cotiza el envío de ese producto a ese departamento,
- Entonces queda una fila en `evento_fuera_cobertura` con ese `producto_id` y ese departamento, y el
  resultado de la cotización no incluye ningún rango de precio.

### Requirement: CAT10 — Cotización de envío con cobertura devuelve rango, días y contraentrega ya formateados

Cuando hay cobertura, el servicio de cotización de envío MUST devolver `cobertura: true`,
`rango_texto` (resultado de `formatearRangoCop` sobre `rango_min_cop`/`rango_max_cop` de la tarifa
elegida), `dias_texto` (resultado de `formatearDias` sobre `dias_min`/`dias_max`) y
`contraentrega_disponible` tomado de la tarifa elegida, sin que el LLM (Fase 07) tenga que calcular
ni redondear nada (R2). MUST NOT devolver ningún texto de política: ni con `contraentrega_disponible` en `true` ni en `false`.
Si el dueño tiene un caso de uso de contra entrega, el LLM lo consulta (CAS12); la semilla no lo crea (CAS13).

(Previously: con `contraentrega_disponible` en `true`, devolvía además `politica_contraentrega_texto` con el texto del caso del
sistema `contra_entrega`, para que el bot lo citara literal.)

Fase que lo implementa: 12d (se retira el texto adjunto)

#### Scenario: Cotización con cobertura devuelve el rango y los días ya formateados de la tarifa elegida

- Dada una tarifa elegida con `rango_min_cop = 30000`, `rango_max_cop = 40000`, `dias_min = 2`,
  `dias_max = 4` y `contraentrega_disponible = true`,
- Cuando se cotiza el envío a un destino que resuelve esa tarifa,
- Entonces el resultado es `cobertura: true` con `rango_texto` igual a
  `formatearRangoCop(30000, 40000)`, `dias_texto` igual a `formatearDias(2, 4)` y
  `contraentrega_disponible: true`.

#### Scenario: La cotización con contra entrega no trae ningún texto de política

- Dada una tarifa elegida con `contraentrega_disponible = true`,
- Cuando se cotiza el envío a un destino que resuelve esa tarifa,
- Entonces el resultado no incluye `politica_contraentrega_texto` ni ningún otro texto de política.

#### Scenario: Cotización con cobertura sin contra entrega

- Dada una tarifa elegida con `contraentrega_disponible = false`,
- Cuando se cotiza el envío a un destino que resuelve esa tarifa,
- Entonces el resultado es `cobertura: true` con `contraentrega_disponible: false` y ningún texto de política.

#### Scenario: Cotizar no consulta el puerto de textos del asistente

- Dado el servicio de cotización construido sin ningún puerto de textos,
- Cuando se cotiza con y sin contra entrega,
- Entonces la cotización se calcula con normalidad.

### Requirement: CAT11 — Cotización de envío sin cobertura devuelve `cobertura: false` y ningún rango ni texto

Cuando no hay cobertura, el servicio de cotización de envío MUST devolver `cobertura: false` y MUST NOT incluir
`rango_texto`, `dias_texto`, `contraentrega_disponible` ni ningún mensaje. El texto que el cliente lee lo consulta el LLM como
un caso de uso del dueño si existe (CAS12; la semilla no lo crea); si no existe, el LLM informa la falta de cobertura sin
inventar condiciones ni prometer ningún contacto.

(Previously: devolvía además el texto del caso del sistema `mensaje_fuera_cobertura` y, sin caso, un texto de respaldo.)

Fase que lo implementa: 12d (se retira el mensaje adjunto)

#### Scenario: Sin cobertura se devuelve solo cobertura falsa, sin ningún rango

- Dado un destino sin ninguna tarifa ni exclusión que aplique,
- Cuando se cotiza el envío a ese destino,
- Entonces el resultado es `cobertura: false`, no incluye `rango_texto` ni `dias_texto` y no incluye ningún mensaje.

#### Scenario: Un destino excluido de la cobertura tampoco trae mensaje

- Dado un destino excluido de la cobertura,
- Cuando se cotiza el envío a ese destino,
- Entonces el resultado es `cobertura: false` sin mensaje y queda el evento fuera de cobertura registrado (CAT9).

### Requirement: CAT13 — Búsqueda de productos activos por palabras clave, sin precio

El sistema MUST exponer un caso de uso de búsqueda que, dado un texto, devuelva como máximo 5
productos activos cuyo nombre o descripción corta contengan alguna de sus palabras clave, ordenados
por número de palabras que coinciden (más coincidencias primero), sin distinguir tildes ni mayúsculas
(`normalizarTexto`, `palabrasClave` de `compartido/texto`). El resultado MUST NOT incluir precio ni
ningún valor en pesos (CAT1) y MUST reutilizar el listado cacheado de activos (CAT4), sin consultar la
base por cada búsqueda.

Fase que lo implementa: 07b (herramienta `buscar_producto`)

#### Scenario: Una coincidencia exacta devuelve un solo resultado

- Dado un catálogo con una sola lámpara activa,
- Cuando se busca "lámpara",
- Entonces el resultado tiene un solo producto, sin precio.

#### Scenario: La búsqueda ignora tildes y mayúsculas

- Dado un producto activo llamado "Lámpara de mesa",
- Cuando se busca "LAMPARA",
- Entonces el producto aparece en el resultado.

#### Scenario: Los productos con más palabras en común van primero

- Dado un producto "Lámpara de mesa roble" y otro "Mesa de centro",
- Cuando se busca "lámpara mesa",
- Entonces "Lámpara de mesa roble" aparece antes que "Mesa de centro".

#### Scenario: La búsqueda devuelve como máximo cinco productos y nunca inactivos

- Dado siete productos activos y uno inactivo que coinciden con el texto,
- Cuando se busca,
- Entonces el resultado tiene exactamente cinco productos y ninguno es el inactivo.

#### Scenario: Una búsqueda sin coincidencias devuelve una lista vacía

- Dado un catálogo sin productos que coincidan,
- Cuando se busca "zapatos",
- Entonces el resultado es una lista vacía.

### Requirement: CAT14 — Fotos de un producto listas para enviar

El sistema MUST exponer un caso de uso que, dado el id o SKU de un producto activo y, opcionalmente, un
ángulo, devuelva la clave de objeto de la foto pedida: la **portada** si no se pide ángulo, o la foto de
ese ángulo si existe. El resultado MUST incluir los ángulos disponibles del producto (los de sus fotos
que tienen ángulo) y el pie de foto (AGT17). Si el producto no existe o está inactivo, MUST rechazarse
como en CAT3. Solo devuelve claves de objeto (MED1), nunca rutas ni URLs.

(Previously: devolvía la clave del collage y las claves de todas las fotos hasta un máximo.)

Fase que lo implementa: 07b; 08b (portada, ángulo y ángulos disponibles)

#### Scenario: Sin ángulo devuelve la portada

- Dado un producto activo con tres fotos, una de ellas portada,
- Cuando se piden sus fotos sin ángulo,
- Entonces el resultado trae la clave de la portada y los ángulos disponibles.

#### Scenario: Con ángulo devuelve la foto de ese ángulo

- Dado un producto activo con fotos de ángulo `frente` y `detalle`,
- Cuando se piden sus fotos con ángulo `detalle`,
- Entonces el resultado trae solo la clave de la foto de detalle.

#### Scenario: Un ángulo que no existe devuelve vacío

- Dado un producto activo sin foto de ángulo `uso`,
- Cuando se piden sus fotos con ángulo `uso`,
- Entonces el resultado no trae ninguna clave.

#### Scenario: Las fotos de un producto inactivo se rechazan

- Dado un producto inactivo con fotos,
- Cuando se piden sus fotos,
- Entonces el sistema devuelve un rechazo y ninguna clave.

### Requirement: CAT15 — Una sola validación de producto

El dominio de `catalogo` MUST validar un producto con una sola función, usada por la creación y la edición: SKU con la
forma `SKU-` seguida de letras, números o guiones (se guarda en mayúsculas); nombre de 1 a 24 caracteres; descripción
corta de 1 a 72; descripción larga no vacía; precio entero en pesos mayor que 0; peso y medidas opcionales, enteros
mayores o iguales a 0. Cada error MUST nombrar el campo y el motivo, sin repetir el valor de los textos.

(Previously: también la usaba el importador, retirado en esta fase.)

Fase que lo implementa: 13a; 13b (sin importador)

#### Scenario: CAT15 — Un producto válido no produce errores

- Dado un producto con SKU `SKU-0101`, nombre, descripciones, precio 45000 y sin medidas,
- Cuando se valida,
- Entonces el resultado es válido y el SKU queda en mayúsculas.

#### Scenario: CAT15 — Cada campo inválido se informa con su motivo

- Dado un producto con SKU `abc`, nombre de 30 caracteres, precio 0 y peso `-5`,
- Cuando se valida,
- Entonces el resultado trae un error por `sku`, `nombre`, `precioCop` y `pesoGramos`, cada uno con su motivo.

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

### Requirement: CAT23 — Validación de una tarifa

El dominio de `catalogo` MUST validar una tarifa con una sola función: el destino es nacional (sin departamento ni
ciudad), un departamento (sin ciudad) o una ciudad de ese departamento; `pesoMinG` entero ≥ 0 y `pesoMaxG` vacío (sin
tope) o entero ≥ `pesoMinG`; `rangoMinCop` y `rangoMaxCop` enteros > 0 con el mínimo ≤ el máximo; `diasMin` y `diasMax`
enteros ≥ 0 con el mínimo ≤ el máximo; `contraentregaDisponible` booleano. Dos tarifas del mismo destino MUST NOT tener
franjas de peso que se solapen, con los extremos incluidos y un `pesoMaxG` vacío como infinito. Cada error MUST nombrar
el campo y el motivo.

Fase que lo implementa: 13b

#### Scenario: CAT23 — Una tarifa válida no produce errores

- Dado una tarifa para Antioquia / Medellín de 0 a 5000 g, de 12000 a 18000 pesos y de 2 a 4 días,
- Cuando se valida,
- Entonces el resultado es válido.

#### Scenario: CAT23 — Cada rango invertido se informa en su campo

- Dado una tarifa con `pesoMinG` 5000 y `pesoMaxG` 1000, `rangoMinCop` mayor que `rangoMaxCop` y `diasMin` mayor que
  `diasMax`,
- Cuando se valida,
- Entonces el resultado trae un error en `pesoMaxG`, otro en `rangoMaxCop` y otro en `diasMax`.

#### Scenario: CAT23 — Franjas contiguas del mismo destino conviven

- Dado una tarifa nacional de 0 a 5000 g,
- Cuando se valida otra nacional de 5001 g sin tope,
- Entonces el resultado es válido.

#### Scenario: CAT23 — Una franja que se solapa con otra del mismo destino es un error

- Dado una tarifa para Atlántico de 0 a 5000 g,
- Cuando se valida otra para Atlántico de 4000 a 8000 g,
- Entonces el resultado trae un error en `pesoMinG` que dice que se solapa con otra franja de ese destino.

#### Scenario: CAT23 — Una ciudad de otro departamento es un error

- Dado una tarifa con departamento Antioquia y la ciudad Santiago de Cali (Valle del Cauca),
- Cuando se valida,
- Entonces el resultado trae un error en `ciudadId`.

### Requirement: CAT24 — Administrar tarifas

`GET /catalogo/tarifas` MUST listar todas las tarifas con su destino (código y nombre de departamento y ciudad),
ordenadas primero las nacionales, luego por nombre de departamento (dentro de él, primero las del departamento entero y
después por nombre de ciudad) y al final por peso mínimo. `POST /catalogo/tarifas` MUST crear una
tarifa válida (CAT23) y responder `201`. `PUT /catalogo/tarifas/{id}` MUST reemplazar todos los campos de una tarifa,
validando el resultado contra las demás del mismo destino sin contarse a sí misma. `DELETE /catalogo/tarifas/{id}` MUST
borrarla. Una tarifa inválida MUST responder `422 tarifa-invalida` con los errores por campo; un id inexistente,
`404 tarifa-no-encontrada`. El cambio MUST regir en la siguiente cotización, sin reiniciar.

Fase que lo implementa: 13b

#### Scenario: CAT24 — Una tarifa nueva rige en la siguiente cotización

- Dado que no hay tarifa para Risaralda / Pereira y sí una nacional,
- Cuando el admin crea una para Pereira de 10000 a 14000 pesos,
- Entonces la siguiente cotización a Pereira devuelve ese rango y no el nacional.

#### Scenario: CAT24 — Editar una tarifa sin cambiar su franja no choca consigo misma

- Dado una tarifa nacional de 0 a 5000 g,
- Cuando el admin cambia solo su rango de precio,
- Entonces la respuesta es `200` con el rango nuevo.

#### Scenario: CAT24 — Una tarifa que se solapa no se crea

- Dado una tarifa para Atlántico de 0 a 5000 g,
- Cuando el admin crea otra para Atlántico de 4000 a 8000 g,
- Entonces la respuesta es `422 tarifa-invalida` y la base no cambia.

#### Scenario: CAT24 — Borrar la tarifa de una ciudad cae a la del departamento

- Dado una tarifa para Antioquia / Medellín y otra para Antioquia,
- Cuando el admin borra la de Medellín,
- Entonces la siguiente cotización a Medellín usa la de Antioquia (CAT8).

#### Scenario: CAT24 — La lista sale en orden de especificidad

- Dado tarifas nacional, de Valle del Cauca y de Antioquia / Medellín,
- Cuando se listan,
- Entonces vienen la nacional, la de Antioquia / Medellín y la de Valle del Cauca, en ese orden.

### Requirement: CAT25 — Administrar zonas sin cobertura

`GET /catalogo/cobertura` MUST listar las zonas sin cobertura con el nombre de su departamento y, si la tiene, de su
ciudad, ordenadas por departamento y ciudad. `POST /catalogo/cobertura` MUST agregar una zona para un departamento entero
(sin ciudad) o para una ciudad de ese departamento, con un motivo opcional de hasta 120 caracteres, y responder `201`. La
misma zona repetida MUST responder `409 zona-duplicada`; una ciudad de otro departamento o un código inexistente,
`422 zona-invalida`. `DELETE /catalogo/cobertura/{id}` MUST quitarla. El cambio MUST regir en la siguiente cotización.

Fase que lo implementa: 13b

#### Scenario: CAT25 — Una ciudad excluida no se cotiza aunque tenga tarifa

- Dado una tarifa para Amazonas,
- Cuando el admin agrega Amazonas / Leticia como zona sin cobertura,
- Entonces la siguiente cotización a Leticia es sin cobertura (CAT7, CAT11).

#### Scenario: CAT25 — Excluir un departamento entero

- Dado el departamento de Chocó sin zona,
- Cuando el admin lo agrega sin ciudad,
- Entonces cualquier ciudad de Chocó se cotiza sin cobertura.

#### Scenario: CAT25 — Una zona repetida se rechaza

- Dado Chocó ya excluido entero,
- Cuando se agrega Chocó sin ciudad otra vez,
- Entonces la respuesta es `409 zona-duplicada`.

#### Scenario: CAT25 — Quitar una zona devuelve la cobertura

- Dado Vaupés excluido y una tarifa nacional,
- Cuando el admin quita la zona,
- Entonces la siguiente cotización a Vaupés usa la tarifa nacional.

### Requirement: CAT26 — Permisos de tarifas y cobertura

Todas las rutas de `/catalogo/tarifas` y `/catalogo/cobertura` MUST admitir solo `admin`: un `asesor` MUST recibir `403`
y sin sesión `401` (ADR-0021).

Fase que lo implementa: 13b

#### Scenario: CAT26 — Un asesor no ve ni edita tarifas

- Dado un usuario `asesor` con sesión,
- Cuando lista las tarifas o agrega una zona,
- Entonces cada respuesta es `403` y la base no cambia.

### Requirement: CAT27 — Catálogo de ejemplo para desarrollo

`npm run catalogo:ejemplo` MUST crear, con los mismos casos de uso de la API (CAT16, CAT17, CAT19, CAT24, CAT25), los
productos, las fotos, las tarifas y las zonas de `datos-desarrollo/catalogo/ejemplo.json`, y dejar activos los productos
que el archivo marca activos. MUST negarse sin escribir nada si ya existe algún producto o si `NODE_ENV` es
`production`. Las fotos se descargan de los enlaces públicos del archivo; una que no se pueda descargar MUST dejar su
producto inactivo con un aviso y no detener el resto.

Fase que lo implementa: 13b

#### Scenario: CAT27 — En una base vacía crea el catálogo de ejemplo

- Dado una base de desarrollo sin productos,
- Cuando se corre el comando con un servidor de fotos falso,
- Entonces existen los productos, las tarifas y las zonas del archivo, y los activos tienen sus fotos.

#### Scenario: CAT27 — Con productos existentes no hace nada

- Dado una base con un producto,
- Cuando se corre el comando,
- Entonces termina con error, lo explica y la base no cambia.

#### Scenario: CAT27 — En producción se niega

- Dado `NODE_ENV = production`,
- Cuando se corre el comando,
- Entonces termina con error sin conectarse a escribir.
