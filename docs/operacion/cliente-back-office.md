# El cliente del back office

**Resumen.** El cliente es una app web (Angular 22 con Angular Material) que vive en `cliente/` y habla con la API por el contrato. Hoy tiene
nueve pantallas en dos grupos del menú: «Inventario», con **Productos** (la ven `admin` y `asesor`; solo el admin la edita), y «Bot», con **Casos de uso**, **Estilo del bot**, **Horario**, **Envíos**, **Tarifas**, **Cobertura** y **Gasto del LLM** (solo para el rol `admin`), más la de iniciar sesión. En desarrollo se
levantan la API (`servicio/`) y el cliente, y el navegador ve un solo origen. Qué se decidió y por qué:
[ADR-0022](../adr/0022-cliente-angular-en-el-repo.md) y [ADR-0023](../adr/0023-estructura-servicio-y-cliente.md).

## Levantarlo en local

Hace falta Node 24.15 o más y Docker para la base y Redis. Los comandos se corren desde la raíz del repositorio.

| Paso | Comando |
|---|---|
| 1. Dependencias de las dos aplicaciones (una vez) | `npm run instalar` |
| 2. Base de datos y Redis | `docker compose -f servicio/docker-compose.yml up -d postgres redis` |
| 3. Tablas | `npm --prefix servicio run prisma:aplicar` |
| 4. Casos del asistente: los textos del bot (una vez) | `npm --prefix servicio run casos:sembrar` |
| 5. Tu usuario administrador (una vez) | `npm --prefix servicio run usuario:crear -- --email tu@correo.co --nombre "Tu nombre" --rol admin` |
| 6. La API (puerto 3000) | `npm --prefix servicio run start:dev` |
| 7. El cliente | `npm --prefix cliente start` y abre <http://localhost:4200> |

El cliente reenvía todo lo que empieza con `/api` a la API (`cliente/proxy.conf.json`). Si cambias `PORT` en
`servicio/.env`,
cambia también el destino de ese archivo. Con `NODE_ENV=development` (el valor de `.env.example`) la cookie de sesión
funciona por `http://localhost`; fuera de desarrollo exige HTTPS.

### Abrirlo desde `https://app.luxeboreal.com`

Con el cliente y la API levantados, el túnel `servidor-local` de Cloudflare publica el servidor de desarrollo en
`https://app.luxeboreal.com`. La ruta del túnel (Zero Trust → Networks → Tunnels → Published application routes)
apunta a `http://localhost:4200`. Solo se expone el cliente: `/api` sigue pasando por el proxy de `ng serve`, así que
el navegador ve un solo origen y no hace falta publicar la API. El host permitido está en `allowedHosts` de
`cliente/angular.json`; otro subdominio hay que agregarlo ahí o `ng serve` responde «Blocked request».

## Qué puedes hacer

| Pantalla | Qué hace | Qué no hace |
|---|---|---|
| **Entrar** | Correo y contraseña. Tras varios fallos seguidos pide esperar y deshabilita el botón | No guarda el correo ni la contraseña en el navegador |
| **Productos** | Lista paginada de los productos del catálogo: portada, nombre, SKU, precio en pesos, cantidad de fotos y estado. Busca (tras 300 ms sin teclear) y filtra por estado. El admin crea con «Nuevo producto», edita con «Editar» (el SKU solo se escribe al crear) y activa o desactiva desde la fila; la ventana de un producto existente trae su galería de fotos: sube varias a la vez (arrastrando o eligiendo; se envían una por una y el error de un archivo no frena a los demás), marca la portada, reordena, elige el ángulo y borra con confirmación. Muestra un aviso fijo: «Desde ahora los productos se administran aquí; no corras `catalogo:importar`» | El asesor solo ve la lista, sin controles de escritura. No deja activar un producto sin fotos ni dejar sin fotos a uno activo (te dice qué falta). Si otra persona cambió el producto mientras lo editabas, avisa y ofrece «Recargar producto». Solo se admiten fotos JPEG, PNG o WebP de hasta 10 MB y 6 por producto. El progreso de cada foto es «Subiendo…», «Lista» o su error, no un porcentaje. No toca el stock (llega en la 13c) |
| **Estilo del bot** | Muestra las secciones como tarjetas en su orden, con su largo y, en la cabecera, un contador del total contra el tope. El buscador (bajo la cabecera) filtra por título o texto. Cada tarjeta se enciende o apaga con su interruptor y se reordena arrastrándola (o con «Posición» en la edición); al pulsarla se abre su lectura (texto completo, largo y estado) y desde ahí «Editar». `+` crea una sección. Muestra la versión vigente y su origen; «Historial» abre una ventana para restaurar una versión anterior, que reemplaza las secciones | No valida el texto: lo rechaza el servidor y te dice el motivo dentro de la ventana, sin borrar lo que escribiste. Si otra persona cambió la sección mientras la editabas, recarga la lista y te pide revisar y volver a guardar. No hay borrar: se apaga |
| **Casos de uso** | Muestra una tarjeta por categoría con su contador y sus primeros casos; al pulsarla se abre una ventana con las tarjetas de sus casos, y un caso abre su lectura y desde ahí «Editar». Busca (tras 300 ms sin teclear) y filtra por categoría y tipo. Las categorías se reordenan arrastrando su tarjeta (sin búsqueda ni filtros activos); «Categorías» abre una ventana para crearlas, renombrarlas, reordenarlas y borrarlas. `+` crea un caso | No borra ni desactiva un caso del sistema, ni cambia su modo (lleva la etiqueta «Sistema»; solo se edita el texto: categoría, título y «cuándo aplica» salen deshabilitados) ni borra una categoría con casos: te dice el motivo. Los casos dentro de una categoría no se reordenan: el servidor no guarda ese orden |
| **Horario** | Muestra los siete días con su rango o «Cerrado»; «Editar horario» abre una ventana con un interruptor y dos horas por día; las excepciones (días cerrados por fecha) se agregan y se quitan una a una, con confirmación al quitar | No valida las horas: el servidor lo hace y la ventana muestra el motivo sin borrar lo escrito |
| **Envíos** | Muestra el recargo de contra entrega y el factor volumétrico; «Editar» abre la ventana | El bot no dice el recargo: es un dato interno de la venta (Fase 13) |
| **Tarifas** | Lista las tarifas de envío en el orden del servidor (primero las nacionales, luego por departamento y ciudad): destino, franja de peso en kilos, rango de precio en pesos, días y contra entrega. «Nueva tarifa» y «Editar» abren una ventana con el alcance (Nacional, Departamento o Ciudad), los selectores de departamento y ciudad (al elegir departamento pide sus ciudades) y el peso en gramos (el máximo vacío es «sin tope»). «Borrar» pide confirmación y dice a qué tarifa caerá el destino. Si no hay ninguna tarifa nacional, un aviso dice que los destinos sin tarifa propia se cotizan como sin cobertura | No valida: lo hace el servidor y la ventana muestra el motivo junto a cada campo (por ejemplo, una franja que se solapa) sin borrar lo escrito. El texto de «a qué cae» es una ayuda calculada con la lista cargada; el bot decide con la regla del servidor. El bot no dice el recargo ni usa texto libre de lugares: se elige por código DANE |
| **Cobertura** | Lista las zonas sin cobertura («departamento entero» o «departamento / ciudad») con su motivo. «Agregar zona» abre una ventana con el departamento, la ciudad opcional y el motivo (hasta 120 caracteres, solo para el equipo); «Quitar» pide confirmación | Una zona repetida se rechaza y la ventana explica que esa zona ya está excluida. El bot no dice el motivo. Una ciudad excluida no se cotiza aunque tenga tarifa |
| **Gasto del LLM** | Muestra el techo mensual (editable), el estado del mes y el gasto acumulado (solo lectura) | No deja cambiar el estado: lo escribe el sistema |

Después de cambiar, ordenar o restaurar el estilo, la pantalla te recuerda correr las evals reales antes de que llegue a
clientes: [cómo se hace](estilo-del-bot.md). **Ayuda de herramientas.** Al editar un caso de intención, bajo «Cuándo aplica» aparecen siete fichas (buscar productos, ver la ficha, cotizar el envío, enviar fotos, guardar los datos del cliente, marcar un lead, avisar a un asesor). Tocar una agrega su frase al texto del campo; son **sugerencias** y **el bot decide** cuándo usar cada capacidad. No aparecen en los casos del sistema. Las fichas viven en `HERRAMIENTAS_DEL_BOT` de `cliente/src/app/areas/asistente/casos/casos.component.ts`: **al sumar una herramienta al agente, agrega su ficha ahí**.

Un caso editado rige en el siguiente mensaje del bot, sin reiniciar; cómo se escribe uno bueno está en [casos del asistente](casos-del-asistente.md). Lo que guardas en «Horario», «Envíos», «Tarifas», «Cobertura» y «Gasto del LLM» rige desde el siguiente mensaje y la pantalla lo dice: [qué cambia cuándo](configuracion-del-negocio.md).

El primer mensaje del bot ya no lleva un aviso fijo pegado. El bot se presenta como asistente automatizado y pide la
aceptación del tratamiento de datos con el caso de uso «Tratamiento de datos» ([casos del asistente](casos-del-asistente.md)):
puedes reescribirlo, pero conserva que habla un asistente automatizado y que termina pidiendo la aceptación. Hasta que el
cliente acepte, el sistema no guarda sus datos aunque el caso no exista. El antiguo caso del sistema `aviso_datos` ya no
existe: la migración de la Fase 12d lo convirtió en este caso conservando tu texto.

## Si algo no sale como esperabas

| Ves | Qué pasó | Qué hacer |
|---|---|---|
| Vuelve a la pantalla de entrar | La sesión venció (por inactividad o por duración máxima) | Inicia sesión otra vez |
| «No tienes permiso para hacer eso» | Tu usuario es `asesor` o cambió de rol | Pídele a un admin. La sesión sigue abierta |
| «Correo o contraseña incorrectos» | No distingue entre un correo que no existe y una contraseña errada, a propósito | Revisa los dos; tras 5 fallos esperas 15 minutos |
| Un motivo en rojo al publicar o guardar | El servidor rechazó el texto (por ejemplo, un valor en pesos) | Corrige el texto; lo escrito sigue ahí |
| «Casos de uso» sale vacía | Todavía no corriste la semilla | `npm --prefix servicio run casos:sembrar` crea los casos del sistema con su texto de respaldo y las categorías iniciales; es idempotente |
| El cliente no llega a la API | La API no está arriba o el puerto del proxy no coincide | Revisa el paso 6 y `cliente/proxy.conf.json` |

Un usuario `asesor` entra y solo ve «Inventario» (la lista de productos, sin controles de escritura); si abre a mano la
dirección de una pantalla del grupo «Bot», vuelve al inicio. Aunque se la sepa, el servidor le responde `403`: el menú solo refleja lo que el servidor permite.

## Comandos del cliente

| Comando (desde la raíz) | Qué hace |
|---|---|
| `npm --prefix cliente start` | Servidor de desarrollo con el proxy a la API |
| `npm --prefix cliente test` | Tests del cliente (Vitest, sin navegador) |
| `npm --prefix cliente run lint` | Lint del cliente, con las reglas de fronteras entre áreas |
| `npm --prefix cliente run build` | Build de producción en `cliente/dist/` |
| `npm --prefix cliente run api:generar` | Regenera el cliente HTTP desde `openapi/openapi.json`; **hazlo cada vez que cambie el contrato** |
| `npm --prefix cliente run api:deriva` | Comprueba que el cliente generado coincide con el contrato |
| `npm --prefix cliente run test:herramientas` | Prueba las fronteras del lint, el proxy y la generación del cliente HTTP |
| `npm --prefix cliente run ci` | Todo lo anterior en orden; `npm run ci` de la raíz lo corre después del servicio |
| `npm run auditoria:cliente` | Auditoría de dependencias del cliente con sus excepciones (`cliente/auditoria-excepciones.json`) |

Si cambias un endpoint de la API: `npm --prefix servicio run contrato:generar` y luego
`npm --prefix cliente run api:generar`, y commitea los dos resultados. Sin eso, `npm run ci` falla en la deriva.

## Cómo se agrega una pantalla nueva

El cliente crece por **áreas**: una carpeta por funcionalidad de negocio en `cliente/src/app/areas/<area>/`, con su
definición (`area.ts`), sus rutas y sus pantallas. Agregar un área es una carpeta nueva y **una línea** en
`areas/registro/registro.ts`; el menú y las rutas salen del registro y del rol. Un área no importa de otra: si dos
necesitan lo mismo, la pieza sube a `compartido/` (interfaz) o a `nucleo/` (transversal) y el lint lo hace cumplir. La
guía para quien escribe código está en la skill `luxeboreal-arquitectura`, sección «Cliente».

### El menú lateral y sus grupos

El menú de la izquierda se arma solo desde `DefinicionArea.menu`. Cada entrada es una **pantalla directa** (lleva a su
`ruta`) o un **grupo** (`hijos`, sin `ruta`) que se despliega y se pliega. Para que un área aparezca como grupo:

```ts
menu: [
  {
    titulo: 'Bot',
    icono: 'smart_toy',
    roles: ['admin'],
    hijos: [
      { titulo: 'Casos de uso', ruta: '/asistente/casos', roles: ['admin'], icono: 'list_alt' },
      { titulo: 'Estilo del bot', ruta: '/asistente/estilo', roles: ['admin'], icono: 'edit_note' },
    ],
  },
],
```

| Qué hace el menú | Detalle |
|---|---|
| Filtra por rol | Oculta las entradas y los hijos que el rol no puede usar; un grupo sin hijos visibles no aparece. El servidor sigue siendo quien decide |
| Marca dónde estás | La pantalla activa se resalta y lleva `aria-current="page"`; el grupo que la contiene arranca desplegado |
| Riel que se expande | En un escritorio el menú es un riel fijo de solo íconos (4.5 rem): el ícono del logo, el de cada grupo o pantalla y el de cerrar sesión; los textos se ocultan y nada desborda a lo ancho. Al pasar el mouse o con el foco del teclado se expande a 16 rem por encima del contenido, sin empujarlo, y se contrae al salir. No hay botón de compactar ni preferencia guardada |
| En un teléfono | A 640 px o menos el menú es un cajón: arranca cerrado, se abre con el botón de la barra mínima (hamburguesa y logo) y se cierra al elegir una pantalla |
| Pie | Muestra el nombre y el rol del usuario y el botón «Cerrar sesión» |

Hoy el menú tiene dos grupos (D7 de la Fase 13a): «Inventario» (área `inventario`, con «Productos») y «Bot» (área
`asistente`, con «Casos de uso», «Estilo del bot», «Horario», «Envíos», «Tarifas», «Cobertura» y «Gasto del LLM»). Las cinco últimas entradas
apuntan por su ruta a las pantallas del área `configuracion`, que conserva sus rutas (`/configuracion/...`), su guardia
de rol y `menu: []`: una entrada puede llevar a la ruta de otra área sin importarla. El registro queda
`[AREA_INVENTARIO, AREA_ASISTENTE, AREA_CONFIGURACION]`.

Todo se maneja con teclado: cada grupo es un botón con `aria-expanded` y el foco se ve. Un ícono sin `icono` propio usa el
del área (o el del grupo, en un hijo).

## Edición en ventana emergente

Las pantallas muestran la información en modo lectura; **«Editar» y «Nuevo» abren una ventana emergente** con el
formulario (`<app-dialogo-edicion>`, en `compartido/`). Ninguna pantalla tiene un formulario de edición fijo en la
página: un test de estructura (`cliente/herramientas/edicion-en-ventana.spec.ts`) lo hace cumplir.

La pantalla pasa a la ventana:

| Entrada | Para qué |
|---|---|
| `titulo`, `[(abierta)]` | Título y estado abierto/cerrado (la pantalla lo abre con su botón «Editar») |
| `[alGuardar]` | Función `() => Promise<void>` con lo que ocurre al guardar; si rechaza, la ventana sigue abierta |
| `[mensajeDeError]` | Convierte ese error en el motivo que se muestra dentro de la ventana (p. ej. el `detail` del `422`) |
| `[hayCambios]` | Si es verdadero, cerrar (Cancelar, Escape o clic fuera) pide confirmar el descarte |
| `etiquetaGuardar`, `mensajeConfirmacion` | Texto del botón principal y, si se da un mensaje, la confirmación previa («Publicar») |

El formulario va como contenido de la ventana (`<app-editor-con-contador>` u otros campos). Lo escrito no se pierde
cuando el servidor rechaza el guardado; al guardar con éxito la ventana se cierra y la pantalla recarga sus datos. El foco
entra al formulario y vuelve al botón que abrió la ventana.

## Componentes, tema e íconos

Las pantallas se arman con **Angular Material** (MIT, sale con cada versión de Angular; `ng update` lo actualiza junto
con el framework).

| Necesitas | Usa |
|---|---|
| Botón, tarjeta, campo de texto, tabla, diálogo, chip | El componente de Material (`mat-flat-button`, `mat-card`, `mat-form-field` + `matInput`, `mat-table`…) |
| El título de una pantalla, sus acciones, su ayuda y sus avisos | `<app-cabecera-pagina titulo="…" [ayuda]="…">` de `compartido/`: el título usa la fuente de títulos (Manrope, token `--luxe-fuente-titulo`) y al final de las acciones hay un solo botón «Ayuda y avisos» (ícono `info`) que abre un panel con la ayuda y la lista de avisos |
| Un aviso que aparece y se guarda | `<app-aviso tipo="error" [flotante]="true">` **dentro** de `<app-cabecera-pagina>`: se ve unos segundos bajo la cabecera, a la derecha, y luego se pliega en el botón «Ayuda y avisos», que muestra cuántos hay y toma el tono del más grave (rojo si hay un error). Un error sigue ahí hasta que alguien lo cierra |
| Un mensaje en línea (error, advertencia, información) | `<app-aviso tipo="error">` de `compartido/` sin `flotante`; Material no trae uno |
| Pedir confirmación antes de actuar | `<app-confirmacion>` de `compartido/` (abre un diálogo de Material) |
| Editar un valor o crear uno | `<app-dialogo-edicion>` de `compartido/` (ver «Edición en ventana emergente») |
| Un ícono | `<mat-icon fontIcon="nombre" aria-hidden="true" />`, con el nombre de [Material Symbols](https://fonts.google.com/icons) |
| La tarjeta de un elemento (caso, sección, categoría) | `<app-tarjeta-elemento>` de `compartido/`: título en su propia fila con la fuente de títulos, vista previa recortada y, al pie, etiquetas y acciones (íconos). `tono` pinta el acento de la izquierda (en Casos: `primario` literal, `secundario` guía, `terciario` sistema); una inactiva se atenúa. Dentro de una ventana la rejilla deja un respiro para que el contorno y la sombra no se recorten |
| Un interruptor dentro de una tarjeta | `mat-slide-toggle` con `hideIcon` y la clase `luxe-interruptor-mini` (32 × 18 px) |
| Una barra de filtros (buscador y listas) | Un contenedor con la clase global `luxe-filtros` (`styles.scss`): densidad -3, campos de 44 px y texto más pequeño |
| Una acción de la cabecera (crear, historial, categorías) | Un `mat-icon-button` con `matTooltip` y `aria-label` (p. ej. `+` con «Crear nuevo caso»); la cabecera ya los compacta (`luxe-compacto`, densidad -2) |
| Un color | Un token del tema, p. ej. `var(--mat-sys-primary)` o `var(--mat-sys-on-surface-variant)`; nunca un valor fijo |

- **Tema**: Material 3 en `cliente/src/styles.scss`; sigue el modo claro u oscuro del sistema.
- **Íconos con `fontIcon`**, no como texto dentro de la etiqueta: así el nombre del ícono no aparece en el texto del
  botón ni lo lee un lector de pantalla.
- **Tablas**: `mat-table` es una tabla de datos simple. Filtros, columnas configurables o exportar no vienen listos; si
  una pantalla los necesita, se decide en un ADR.

## Qué falta

- **Producción.** Cómo se sirve el cliente bajo el mismo dominio de la API se decide en la Fase 09b (P55). Hasta
  entonces el cliente solo corre en local.
- **Más pantallas.** El perfil del bot, los escenarios, el stock y las ventas llegan en fases siguientes, como
  áreas nuevas.
