# Tasks: fase-13a-catalogo-back-office

- Modo TDD: **estricto** (CLAUDE.md, `openspec/config.yaml`) · Runner: Vitest (`npm test`, `npm run test:integracion`,
  `npm run test:e2e`; cliente: `npm --prefix cliente test`).
- Review requerida: **RDD** (la 13a no exige `judgment-day`).
- Publicación (P82): cada slice es una rama apilada, se sube y su CI debe quedar en verde; **no se fusiona a `main` sin la
  revisión del dueño**.
- Antes de cada push: batería completa del servicio dentro de `servicio/` (lint, typecheck, fronteras,
  `contrato:deriva`, `commits`, `unit`, `integracion`, `e2e`, `evals`) y, si toca `cliente/`, `npm --prefix cliente run ci`.
  Las fallas de Docker Hub (`429`) en la nube se distinguen contra `main` y se anotan aquí.

## Slices

| Slice | Rama | Tareas | Pronóstico de líneas |
|---|---|---|---|
| p0 | `fase-13a-catalogo-back-office` | Spec (este change) | solo documentación |
| p1 | `fase-13a-p1-productos` | T1, T2 | ~400 |
| p2 | `fase-13a-p2-fotos` | T3 | ~400 |
| p3 | `fase-13a-p3-api` | T4 | ~400 |
| p4 | `fase-13a-p4-cliente-productos` | T5, T7 | ~400 |
| p5 | `fase-13a-p5-cliente-fotos` | T6 | ~350 |
| p6 | `fase-13a-p6-cierre` | T8 | ~200 |

Cada rama sale de la anterior; el PR de cada una apunta a la anterior (`stacked-to-main`).

## Tareas

- [x] **T1 — Validación y creación de productos (CAT15, CAT16).** `dominio/validar-producto.ts` con las reglas del
  importador y `validar-catalogo.ts` llamándola (D2); puerto `RepositorioCatalogoAdmin` y su adaptador Prisma; caso de
  uso `CrearProducto` (inactivo, SKU en mayúsculas, `409 sku-duplicado`, `422 producto-invalido`). RED: unit de CAT15,
  incluido el escenario del importador, e integración de CAT16 contra Postgres. Ruta: inline.
- [x] **T2 — Edición, activación y caché (CAT17, CAT18).** `EditarProducto` con bloqueo optimista por `actualizado` (D3),
  SKU inmutable, `producto-sin-fotos` al activar, invalidación de la caché tras confirmar con `warn` si Redis falla (D6).
  RED: escenarios de CAT17 y CAT18 en integración (Postgres y Redis reales). Ruta: inline.
- [x] **T3 — Fotos (CAT19, CAT20, MED6).** `redimensionarFoto` pasa a `medios` y el importador la importa de allí;
  `SubirFoto` y `GestionarFotos` con D5. RED: integración contra MinIO (subir, portada, límite, ángulo, borrar y objeto
  borrado). Ruta: inline.
- [x] **T4 — API de productos y fotos (CAT21, CAT22).** Controladores `productos` y `fotos`, esquemas Zod,
  `FileInterceptor` (D4), listado paginado con búsqueda sin tildes, roles (`admin`, `asesor` en lectura) y contrato
  regenerado (`contrato:generar`, `contrato:deriva`, `contrato:lint`, `contrato:diff`). RED: e2e de CAT21 y CAT22 y de los
  errores RFC 9457 de CAT16, CAT17, CAT19 y CAT20 (incluido `413`). Ruta: inline.
- [x] **T5 — Cliente: área Inventario y «Productos» (SHL13).** Cliente HTTP regenerado (`api:generar`), área con roles,
  lista con buscador y filtro de estado, ventana de edición con errores por campo, aviso de edición ajena y aviso de no
  correr el importador. RED: tests de componente de SHL13. Ruta: inline.
- [x] **T6 — Cliente: galería de fotos (SHL14).** Subida múltiple con progreso y error por archivo, orden, portada,
  ángulo y borrado con confirmación. RED: tests de componente de SHL14. Ruta: inline.
- [x] **T7 — Cliente: menú en dos grupos (SHL15, SHL11).** Área `asistente` titulada «Bot» con las cinco entradas,
  `configuracion` con `menu: []` (D7). RED: tests de SHL15 y del escenario modificado de SHL11. Ruta: inline.
- [x] **T8 — Cierre.** e2e de punta a punta: crear un producto por la API, subirle una foto, activarlo y verlo en el
  catálogo compacto y en la ficha del bot (CAT18); guía `docs/operacion/catalogo.md` (con el aviso de no correr el
  importador hasta la 13b) y fila en el mapa de documentación de `CLAUDE.md`; `docs/operacion/cliente-back-office.md` al
  día; `verify-report.md`; deltas fusionados en `openspec/specs/`; change archivado; `docs/fases/README.md` al día.
- [ ] **`[manual]` — Prueba del dueño (fuera del conteo de tareas).** Crear un producto real, subir sus fotos, activarlo
  y preguntar por él por WhatsApp. No bloquea el cierre en código.

## Evidencia

(Se llena al implementar: RED observado, GREEN, commit y CI de cada tarea.)

- **T1** (`cc17c44`). RED: `validar-producto.spec.ts` falló por módulo inexistente; la integración de CAT16 se escribió con el
  código ya presente, y se comprobó con mutaciones (activo `true` y sin captura de `P2002`: fallan 3 de 5). GREEN: unit
  `validar-producto` y `validar-catalogo` (el importador conserva columnas, filas y mensajes), integración
  `administracion-productos.spec.ts` 5/5. Desviación: los errores de dominio son uniones `{ ok: false, razon }` como en el
  asistente (`AdministrarCasos`); el mapeo a RFC 9457 es de T4.
- **T2** (`02af8ef`). RED: `edicion-productos.spec.ts` falló por `editar-producto.js` inexistente. GREEN: 12/12 contra Postgres y
  Redis reales (CAT17, CAT18, `actualizado` en crear/editar/activar/desactivar, concurrencia); mutaciones sin `actualizado`
  en el `where`, sin chequeo de fotos y sin invalidación hacen fallar 5 tests. Batería: lint, typecheck, fronteras,
  `npm test` (1841) y `test:integracion` (513) en verde.
- **T3** (`f4f864e`). RED: `fotos-productos.spec.ts` (21 tests contra Postgres, Redis y MinIO reales) se escribió con el código
  ya presente y se comprobó con mutaciones (portada siempre `true`, sin pasar la portada al borrar, límite `>` en vez de `>=`,
  sin borrar el objeto huérfano ni el de una foto borrada: fallan 6 de 21). GREEN: 21/21 (CAT19, CAT20 y CAT18 para fotos, incluida
  la subida simultánea con 5 fotos). `redimensionarFoto` pasó a `medios` sin cambiar los tests MED6 del importador. Batería: lint,
  typecheck, fronteras, `npm test` (1843) y `test:integracion` (534) en verde. Desviaciones: no había generador de UUID v7 en el
  código, así que `generar-uuid-v7.ts` lo arma con la hora del `Clock`; el tope de 10 MB y el multipart son de T4.
- **T4** (`69f7e1f`). RED: `catalogo-productos.e2e-spec.ts` (26 tests e2e con la app completa y sesiones reales de admin y asesor) se
  escribió con el código ya presente y se comprobó con mutaciones (sin el filtro del 413, sin `.strict()`, roles cambiados:
  fallan 4 de 26). GREEN: 26/26 (CAT16, CAT17, CAT19, CAT20, CAT21 y CAT22 con sus errores RFC 9457). Batería: lint, typecheck,
  fronteras, `npm test` (1852), `test:integracion` (534), `test:e2e` (148), `evals`, `contrato:deriva`, `contrato:lint` (0
  errores) y `contrato:diff` (sin cambios incompatibles). Desviaciones: nueve códigos nuevos en `catalogo-codigos.ts` (los ocho
  de la spec y `orden-fotos-invalido`); el `@Body` de la subida no lleva esquema de zod porque taparía el multipart del
  contrato, así que `angulo` se valida con `safeParse`; el e2e usa el almacenamiento en memoria.
- **T5** (`baf94d8`). RED: `productos.component.spec.ts` falló al compilar por `./productos.component` inexistente. GREEN: 8 tests
  de SHL13 (crear, motivo por campo, edición ajena con recarga, activar sin fotos, SKU deshabilitado, buscar, asesor sin
  controles, lista con precio en pesos y aviso del importador) y el del registro; `npm test` 209/209. Desviaciones: el motivo
  por campo sale del `detail` del 422 (`campo: motivo`), porque `errores[].problema` llega redactado como «valor»; «Editar»
  lee el producto con `obtenerProducto` para traer `actualizado` y las fotos; el paginador de Material se traduce a español.
- **T6** (`27f6fa5`, ajuste `da3b19a`). RED: `galeria-fotos.component.spec.ts` falló al compilar por el componente inexistente.
  GREEN: 7 tests de SHL14 (tres fotos a la vez, una rechazada sin frenar a las demás, errores por código, portada y orden,
  ángulo, borrar con confirmación y cancelar) más el de la ventana del producto. Desviaciones: el cliente HTTP generado no
  reporta progreso, así que cada archivo muestra «Subiendo…», «Lista» o su error (barra indeterminada), no un porcentaje; el
  orden se cambia con «Mover antes/después» (sin arrastrar); la prueba SHL8 de `herramientas/` obligó a elegir el ángulo con
  un menú y a crear la entrada de archivos en código, no en la plantilla.
- **T7** (`76b99e1`). RED: 2 de 4 tests de `shell/menu-registro.spec.ts` fallaron (grupos y rutas del menú con el registro real).
  GREEN: SHL15 (admin, rutas de Configuración, asesor), SHL11 modificado «Un asesor no ve las pantallas de configuración» y
  tres de navegación en `app.routes.spec.ts`; `registro.spec.ts` ajustado a los grupos nuevos. Batería:
  `npm --prefix cliente run ci` (lint, 224 tests, 22 de herramientas, build, `api:deriva`) y `npm run commits` en verde.
- **T8** (commits de `fase-13a-p6-cierre`). e2e de CAT18 de punta a punta (`catalogo-punta-a-punta.e2e-spec.ts`: crear, subir
  foto, activar y ver el producto en el catálogo compacto y en la ficha del bot, con el catálogo caliente antes de crearlo),
  guía `docs/operacion/catalogo.md`, fila en el mapa de `CLAUDE.md`, `verify-report.md`, deltas fusionados en
  `openspec/specs/` y change archivado. `cliente-back-office.md` ya reflejaba el área Inventario y el menú en dos grupos.
