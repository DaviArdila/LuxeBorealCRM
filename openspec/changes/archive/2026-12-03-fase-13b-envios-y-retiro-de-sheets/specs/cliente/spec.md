# Delta for cliente

## Purpose

El grupo «Bot» (SHL15) gana las pantallas «Tarifas» y «Cobertura» (P83), solo para `admin`, con la ventana emergente de
SHL8 y el cliente HTTP generado (ADR-0022). Con el importador retirado, «Productos» deja de mostrar el aviso de no
correrlo.

## Nota de implementación

El prefijo `SHL#` continúa desde SHL15 (Fase 13a). Los tests de componentes se nombran `"<id> — <título del escenario>"`.

## ADDED Requirements

### Requirement: SHL16 — Pantalla «Tarifas»

La pantalla «Tarifas» MUST listar las tarifas de CAT24 en su orden, con el destino («Nacional», el departamento o
«departamento / ciudad»), la franja de peso en kilos legibles, el rango de precio formateado en pesos, los días y si
admite contra entrega. MUST ofrecer «Nueva tarifa» y «Editar», que abren la ventana de SHL8 con un selector de alcance
(nacional, departamento o ciudad), selectores de departamento y ciudad alimentados por GEO1 y los demás campos de CAT23,
y «Borrar» con una confirmación que dice a qué tarifa caerá ese destino. Un `422 tarifa-invalida` MUST mostrar el motivo
junto a cada campo y conservar lo escrito. Si no existe ninguna tarifa nacional, MUST mostrar un aviso de que los
destinos sin tarifa propia se cotizan como sin cobertura.

Fase que lo implementa: 13b

#### Scenario: SHL16 — Crear una tarifa para una ciudad

- Dado la pantalla «Tarifas»,
- Cuando el admin elige alcance «Ciudad», Risaralda, Pereira, llena los campos y guarda,
- Entonces el cliente llama a `crearTarifa` con los códigos DANE y la lista muestra «Risaralda / Pereira».

#### Scenario: SHL16 — Elegir un departamento carga sus ciudades

- Dado la ventana de una tarifa con alcance «Ciudad»,
- Cuando el admin elige Antioquia,
- Entonces el cliente pide las ciudades de `05` y el selector de ciudad las muestra.

#### Scenario: SHL16 — Una franja que se solapa muestra su motivo

- Dado un `422 tarifa-invalida` con un error en `pesoMinG`,
- Cuando el admin guarda,
- Entonces la ventana muestra el motivo junto al peso mínimo y conserva lo escrito.

#### Scenario: SHL16 — Borrar dice a qué cae el destino

- Dado la tarifa de Antioquia / Medellín y una de Antioquia,
- Cuando el admin pide borrar la de Medellín,
- Entonces la confirmación dice que Medellín pasará a usar la tarifa de Antioquia.

#### Scenario: SHL16 — Sin tarifa nacional aparece el aviso

- Dado una lista de tarifas sin ninguna nacional,
- Cuando el admin abre la pantalla,
- Entonces ve el aviso de que los destinos sin tarifa propia se cotizan como sin cobertura.

### Requirement: SHL17 — Pantalla «Cobertura»

La pantalla «Cobertura» MUST listar las zonas sin cobertura de CAT25 («departamento entero» o «departamento / ciudad»,
con su motivo) y ofrecer «Agregar zona», con los selectores de GEO1 y la ciudad opcional, y «Quitar» con confirmación.
Un `409 zona-duplicada` MUST explicar que esa zona ya está excluida.

Fase que lo implementa: 13b

#### Scenario: SHL17 — Agregar una ciudad sin cobertura

- Dado la pantalla «Cobertura»,
- Cuando el admin agrega Amazonas / Leticia con un motivo,
- Entonces el cliente llama a `agregarZonaSinCobertura` y la lista la muestra.

#### Scenario: SHL17 — Una zona repetida se explica

- Dado un `409 zona-duplicada`,
- Cuando el admin agrega la zona,
- Entonces la pantalla explica que esa zona ya está excluida.

#### Scenario: SHL17 — Quitar pide confirmación

- Dado una zona de la lista,
- Cuando el admin la quita,
- Entonces aparece una confirmación y solo al aceptar se llama a la ruta de borrado.

## MODIFIED Requirements

### Requirement: SHL15 — El menú tiene dos grupos: «Inventario» y «Bot»

El menú lateral MUST mostrar dos grupos: «Inventario», con «Productos», y «Bot», con «Casos de uso», «Estilo del bot»,
«Horario», «Envíos», «Tarifas», «Cobertura» y «Gasto del LLM», en ese orden. Las rutas existentes MUST NOT cambiar
(`/asistente/...`, `/configuracion/...`), de modo que un enlace guardado siga funcionando. Cada entrada MUST conservar sus
roles: un `asesor` MUST ver solo «Inventario».

(Previously: «Bot» tenía cinco entradas, sin «Tarifas» ni «Cobertura».)

Fase que lo implementa: 13a; 13b (tarifas y cobertura)

#### Scenario: SHL15 — El admin ve los dos grupos con sus entradas

- Dado un usuario `admin`,
- Cuando el shell arma el menú,
- Entonces ve «Inventario» con «Productos» y «Bot» con sus siete entradas en orden, y ningún grupo «Asistente» ni
  «Configuración».

#### Scenario: SHL15 — Las rutas de Configuración siguen funcionando

- Dado un admin,
- Cuando navega a `/configuracion/horario`,
- Entonces ve la pantalla «Horario» y el menú marca «Horario» dentro de «Bot».

#### Scenario: SHL15 — Un asesor solo ve «Inventario»

- Dado un usuario `asesor`,
- Cuando el shell arma el menú,
- Entonces solo aparece «Inventario» y navegar a `/asistente/casos` lo lleva a `/`.

### Requirement: SHL13 — Pantalla «Productos»

El área `inventario` MUST tener la pantalla «Productos» con la lista paginada de CAT22 (portada, nombre, SKU, precio
formateado en pesos, cantidad de fotos y estado), un buscador y un filtro por estado. Para `admin` MUST ofrecer «Nuevo
producto» y «Editar», que abren la ventana de SHL8 con los campos de CAT15 (el SKU solo editable al crear), y
«Activar»/«Desactivar». Un `422` MUST mostrar el motivo junto a cada campo y conservar lo escrito; un
`409 producto-modificado` MUST avisar que otra persona lo cambió y ofrecer recargar; un `409 producto-sin-fotos` MUST
explicar que primero hay que subir una foto. Un `asesor` MUST ver la lista sin ningún control de escritura. La pantalla
MUST NOT mencionar el importador.

(Previously: mostraba un aviso de no correr `catalogo:importar`, retirado en esta fase.)

Fase que lo implementa: 13a; 13b (sin aviso del importador)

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
