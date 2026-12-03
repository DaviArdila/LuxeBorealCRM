# Delta for catalogo

## Purpose

Las tarifas de envío y las zonas sin cobertura se administran desde el back office (Fase 13b, P83), y el importador desde
Google Sheets o CSV se retira (P79). La cotización (CAT6-CAT11) no cambia: sigue leyendo `tarifa_estimada` y
`zona_sin_cobertura` de la base en cada llamada, así que un cambio rige desde el siguiente mensaje. **R1/R2** siguen
intactas: los rangos se guardan en pesos enteros y el bot los recibe ya formateados (CAT10). **R14**: los logs nombran ids
y conteos.

## Nota de implementación

Cada test MUST nombrarse `"<id> — <título del escenario>"` con el título exacto de abajo. El prefijo `CAT#` continúa
desde CAT22 (Fase 13a). Las rutas son relativas a `/api/v1`. Los errores siguen RFC 9457 (ADR-0011) con el `type`
indicado.

## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

Se retiran al archivar este change (P79, P83): el importador desde Google Sheets o CSV deja de existir.

| Requisito | Motivo | Reemplazado por |
|---|---|---|
| IMP1 — Lectura de las pestañas del catálogo desde Sheets o desde un directorio local | Se retiran Sheets y el comando | CAT16, CAT24, CAT25 |
| IMP2 — Detección de hoja no compartida o pestaña inexistente | Sin Sheets | — |
| IMP3 — Validación de los campos obligatorios de un producto | La validación es una función compartida | CAT15 |
| IMP4 — Validación de las fotos de un producto activo | Las fotos se suben en la pantalla | CAT17 (`producto-sin-fotos`), CAT19, CAT20 |
| IMP5 — Peso y medidas del producto son opcionales pero deben ser enteros cuando se informan | Igual que IMP3 | CAT15 |
| IMP6 — Validación de las franjas de peso y del rango de una tarifa | Las tarifas tienen su pantalla | CAT23 |
| IMP7 — Serialización de un parámetro a jsonb según su clave, y advertencia para clave desconocida | Los parámetros se editan en Configuración | CFG1-CFG6 |
| IMP8 — Fecha de excepción de horario parseable | El horario se edita en Configuración | CFG2 |
| IMP9 — Resolución de departamento y ciudad a código DANE en cobertura y tarifas | La interfaz elige por código | CAT23, CAT25, GEO1 |
| IMP10 — Cualquier fila inválida o foto no descargable deja la base exactamente como estaba | Sin importador | CAT16, CAT24, CAT25 (cada operación es atómica) |
| IMP11 — Escritura todo-o-nada del catálogo dentro de una sola transacción | Sin importador | — |
| IMP12 — Invalidación de CACHE_CATALOGO al finalizar una importación exitosa | Sin importador | CAT18 |
| IMP13 — Comando CLI catalogo:importar con --sheet-id, --dir y --solo-validar | Se retira el comando | CAT27 (solo desarrollo) |
| IMP14 — El importador lee el ángulo de cada foto | El ángulo se marca en la pantalla | CAT19, CAT20 |
| IMP15 — El collage del importador es opcional y está apagado por defecto | Se retira el collage | — |
