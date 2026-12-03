# Delta for cliente

## Purpose

El cliente queda con dos áreas en el menú (P83): **Inventario**, con la pantalla «Productos», y **Bot**, con todo lo que
el bot usa como contexto (casos de uso, estilo, horario, envíos y gasto del LLM). «Productos» la ven `admin` y `asesor`;
solo el `admin` ve los controles que escriben. Usa la ventana emergente de SHL8 para editar y el cliente HTTP generado
(ADR-0022): ninguna llamada se escribe a mano.

## Nota de implementación

El prefijo `SHL#` continúa desde SHL12. Los tests de componentes se nombran `"<id> — <título del escenario>"`.

## ADDED Requirements

### Requirement: SHL13 — Pantalla «Productos»

El área `inventario` MUST tener la pantalla «Productos» con la lista paginada de CAT22 (portada, nombre, SKU, precio
formateado en pesos, cantidad de fotos y estado), un buscador y un filtro por estado. Para `admin` MUST ofrecer «Nuevo
producto» y «Editar», que abren la ventana de SHL8 con los campos de CAT15 (el SKU solo editable al crear), y
«Activar»/«Desactivar». Un `422` MUST mostrar el motivo junto a cada campo y conservar lo escrito; un
`409 producto-modificado` MUST avisar que otra persona lo cambió y ofrecer recargar; un `409 producto-sin-fotos` MUST
explicar que primero hay que subir una foto. Un `asesor` MUST ver la lista sin ningún control de escritura.

Fase que lo implementa: 13a

#### Scenario: SHL13 — El admin crea un producto

- Dado la pantalla «Productos» de un admin,
- Cuando abre «Nuevo producto», llena los campos y guarda,
- Entonces el cliente llama a `crearProducto` y la lista muestra el producto inactivo.

#### Scenario: SHL13 — Un campo inválido muestra su motivo

- Dado un `422 producto-invalido` con un error en `precioCop`,
- Cuando el admin guarda,
- Entonces la ventana muestra el motivo junto al precio y conserva lo escrito.

#### Scenario: SHL13 — Una edición ajena avisa y ofrece recargar

- Dado un `409 producto-modificado`,
- Cuando el admin guarda,
- Entonces la ventana avisa que otra persona lo cambió y ofrece recargar el producto.

#### Scenario: SHL13 — Activar sin fotos explica qué falta

- Dado un `409 producto-sin-fotos`,
- Cuando el admin activa un producto,
- Entonces la pantalla explica que primero hay que subir una foto.

#### Scenario: SHL13 — El SKU no se edita en un producto existente

- Dado la ventana de edición de un producto existente,
- Cuando se abre,
- Entonces el SKU se muestra sin poder cambiarse.

#### Scenario: SHL13 — Buscar filtra la lista

- Dado la lista de productos,
- Cuando se escribe en el buscador,
- Entonces el cliente pide la lista con `buscar` y muestra el resultado.

#### Scenario: SHL13 — Un asesor ve la lista sin controles de escritura

- Dado un usuario `asesor`,
- Cuando abre «Productos»,
- Entonces ve la lista y no aparecen «Nuevo producto», «Editar», «Activar» ni «Desactivar».

### Requirement: SHL14 — Fotos del producto

La ventana de un producto existente MUST mostrar sus fotos en orden con su portada y su ángulo y, para `admin`, permitir
subir una o varias a la vez (arrastrando o eligiendo archivos), cambiar el orden, marcar la portada, elegir el ángulo y
borrar con confirmación. Cada subida MUST mostrar su progreso y su error (`foto-invalida`, `limite-fotos`,
`archivo-muy-grande`) sin detener las demás.

Fase que lo implementa: 13a

#### Scenario: SHL14 — Subir varias fotos a la vez

- Dado un producto sin fotos,
- Cuando el admin suelta tres imágenes,
- Entonces el cliente las sube una por una y la galería muestra las tres con la primera como portada.

#### Scenario: SHL14 — Una foto rechazada no detiene las demás

- Dado tres archivos, uno de ellos no es imagen,
- Cuando el admin los sube,
- Entonces dos quedan en la galería y el tercero muestra su error.

#### Scenario: SHL14 — Cambiar la portada y el orden

- Dado un producto con tres fotos,
- Cuando el admin marca otra portada y mueve una foto,
- Entonces el cliente llama a las rutas de CAT20 y la galería refleja el cambio.

#### Scenario: SHL14 — Borrar pide confirmación

- Dado una foto,
- Cuando el admin la borra,
- Entonces aparece una confirmación y solo al aceptar se llama a la ruta de borrado.

### Requirement: SHL15 — El menú tiene dos grupos: «Inventario» y «Bot»

El menú lateral MUST mostrar dos grupos: «Inventario», con «Productos», y «Bot», con «Casos de uso», «Estilo del bot»,
«Horario», «Envíos» y «Gasto del LLM», en ese orden. Las rutas existentes MUST NOT cambiar (`/asistente/...`,
`/configuracion/...`), de modo que un enlace guardado siga funcionando. Cada entrada MUST conservar sus roles: un `asesor`
MUST ver solo «Inventario».

Fase que lo implementa: 13a

#### Scenario: SHL15 — El admin ve los dos grupos con sus entradas

- Dado un usuario `admin`,
- Cuando el shell arma el menú,
- Entonces ve «Inventario» con «Productos» y «Bot» con sus cinco entradas en orden, y ningún grupo «Asistente» ni
  «Configuración».

#### Scenario: SHL15 — Las rutas de Configuración siguen funcionando

- Dado un admin,
- Cuando navega a `/configuracion/horario`,
- Entonces ve la pantalla «Horario» y el menú marca «Horario» dentro de «Bot».

#### Scenario: SHL15 — Un asesor solo ve «Inventario»

- Dado un usuario `asesor`,
- Cuando el shell arma el menú,
- Entonces solo aparece «Inventario» y navegar a `/asistente/casos` lo lleva a `/`.

## MODIFIED Requirements

### Requirement: SHL11 — Las pantallas de Configuración del negocio

El área `configuracion` MUST tener las pantallas «Horario», «Envíos» y «Gasto del LLM», solo para `admin`, cada una en modo
lectura con «Editar» que abre la ventana de SHL8, y MUST mostrarlas en el grupo «Bot» del menú (SHL15). «Horario» MUST
mostrar los siete días y las excepciones con alta y baja; «Envíos», el recargo y el factor volumétrico; «Gasto del LLM»,
el techo editable y el estado y el gasto del mes solo de lectura. Un `422` MUST mostrar el motivo de cada campo en la
ventana. Tras guardar MUST mostrar que el cambio rige desde el siguiente mensaje.

(Previously: las tres pantallas formaban su propio grupo «Configuración» en el menú.)

Fase que lo implementa: 12; 13a (grupo «Bot»)

#### Scenario: Editar el horario por día

- Dado la pantalla «Horario» con sus siete días,
- Cuando el admin edita el lunes y guarda,
- Entonces el cliente llama a `guardarHorario` y la pantalla muestra el lunes nuevo.

#### Scenario: Agregar y quitar una excepción

- Dado la pantalla «Horario»,
- Cuando el admin agrega una fecha con motivo y luego la quita,
- Entonces la excepción aparece mientras existe y desaparece al quitarla.

#### Scenario: Editar el recargo y el factor volumétrico

- Dado la pantalla «Envíos»,
- Cuando el admin cambia el recargo y guarda,
- Entonces el cliente llama a `guardarConfiguracionEnvios` y la pantalla muestra el valor nuevo y que rige desde el siguiente mensaje.

#### Scenario: El estado del techo es de solo lectura

- Dado la pantalla «Gasto del LLM»,
- Cuando el admin la abre,
- Entonces ve el techo editable, el estado y el gasto del mes sin controles para modificarlos.

#### Scenario: Un campo inválido muestra su motivo en la ventana

- Dado un `422` con el motivo del recargo,
- Cuando el admin guarda,
- Entonces la ventana muestra ese motivo junto al campo y conserva lo escrito.

#### Scenario: Un asesor no ve las pantallas de configuración

- Dado un usuario con rol `asesor`,
- Cuando el shell arma el menú,
- Entonces no aparece el grupo «Bot» y navegar a `/configuracion/horario` lo lleva a `/`.
