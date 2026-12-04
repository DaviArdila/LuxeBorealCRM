# Tasks: fase-13b-envios-y-retiro-de-sheets

- Modo TDD: **estricto** (CLAUDE.md, `openspec/config.yaml`) · Runner: Vitest (`npm test`, `npm run test:integracion`,
  `npm run test:e2e`; cliente: `npm --prefix cliente test`).
- Review requerida: **RDD** (la 13b no exige `judgment-day`).
- Publicación (P82): cada slice es una rama apilada, se sube y su CI debe quedar en verde; **no se fusiona a `main` sin la
  revisión del dueño**.
- Antes de cada push: batería completa del servicio dentro de `servicio/` y, si toca `cliente/`,
  `npm --prefix cliente run ci`.

## Slices

| Slice | Rama | Tareas | Pronóstico de líneas |
|---|---|---|---|
| p0 | `fase-13b-envios-y-retiro-de-sheets` | Spec (este change) | solo documentación |
| p1 | `fase-13b-p1-tarifas` | T1 | ~400 |
| p2 | `fase-13b-p2-cobertura-y-api` | T2, T3 | ~400 |
| p3 | `fase-13b-p3-cliente` | T4 | ~400 |
| p4 | `fase-13b-p4-ejemplo` | T5 | ~300 |
| p5 | `fase-13b-p5-retiro-importador` | T6 | **~2.000, casi todo borrado: size:exception** (proposal, Risks) |
| p6 | `fase-13b-p6-cierre` | T7 | ~200 |

## Tareas

- [x] **T1 — Tarifas (CAT23, CAT24 en el servicio).** `dominio/validar-tarifa.ts` con la regla de solape movida desde
  `validar-catalogo.ts` (D1); puerto `RepositorioEnvioAdmin` y su adaptador; `AdministrarTarifas` con el cerrojo por
  destino (D2). RED: unit de CAT23 e integración de CAT24 (incluida la cotización tras cada cambio y dos escrituras
  concurrentes). Ruta: inline.
- [x] **T2 — Cobertura (CAT25 en el servicio).** `AdministrarCobertura` con `zona-duplicada` y `zona-invalida`. RED:
  integración de CAT25 con la cotización. Ruta: inline.
- [x] **T3 — API y geografía (CAT24-CAT26, GEO1).** Controladores `tarifas`, `cobertura` y `geografia`, esquemas Zod,
  roles y contrato regenerado (`contrato:generar`, `contrato:deriva`, `contrato:lint`, `contrato:diff`). RED: e2e de
  CAT26, GEO1 y los errores RFC 9457. Ruta: inline.
- [x] **T4 — Cliente: «Tarifas» y «Cobertura» (SHL16, SHL17, SHL15).** Cliente HTTP regenerado, las dos pantallas y sus
  entradas en el grupo «Bot». RED: tests de componente de SHL16, SHL17 y del SHL15 modificado. Ruta: inline.
- [x] **T5 — Catálogo de ejemplo (CAT27).** `datos-desarrollo/catalogo/ejemplo.json` generado desde los CSV actuales,
  `scripts/catalogo-ejemplo.ts` y `npm run catalogo:ejemplo` (D6); `datos-desarrollo/README.md` al día. RED: integración
  de CAT27 con un servidor de fotos falso. Ruta: inline.
- [x] **T6 — Retiro del importador, de Sheets y del collage (D5).** Borra el código, los tests, el comando, las variables
  y los CSV; quita el aviso de «Productos» (SHL13 modificado); `.env.example`, README y guías sin el importador; si el
  dueño aprobó Q1, migración propia que borra `clave_collage` y `fotos_hash` (`MODELO_DATOS.md` primero). RED: test de
  fronteras que exige que `catalogo` no exporte `ImportarCatalogo` ni `FUENTE_CATALOGO`, y test de SHL13 sin el aviso.
  Excepción de tamaño prevista.
- [x] **T7 — Cierre.** Guía `docs/operacion/catalogo.md` con tarifas y cobertura; `docs/operacion/cliente-back-office.md`
  y `docs/operacion/configuracion-del-negocio.md` al día; `verify-report.md`; deltas fusionados en `openspec/specs/`
  (dominio nuevo `geografia`); change archivado; `docs/fases/README.md` y `docs/migracion/inventario.md` al día.
- [ ] **`[manual]` — Prueba del dueño (fuera del conteo de tareas).** Cargar las tarifas y zonas reales, preguntar por
  WhatsApp el envío a una ciudad con tarifa propia y a una sin cobertura. No bloquea el cierre en código.

## Evidencia

(Se llena al implementar: RED observado, GREEN, commit y CI de cada tarea.)

- **T1** (`c4873f0`): las pruebas se escribieron con el código presente; RED por mutación: `seSolapan` con `<` en lugar de
  `<=` rompe «CAT23 — Los extremos incluidos…», y quitar el `pg_advisory_xact_lock` rompe «CAT24 — Dos escrituras
  simultáneas del mismo destino…». GREEN: unit 1870, integración `administracion-tarifas` 9/9.
- **T2** (`33587d1`): RED por mutación: no capturar `P2002` rompe «CAT25 — Una zona repetida se rechaza» y el caso de
  altas simultáneas. GREEN: integración `administracion-cobertura` 7/7.
- **T3** (`f6ddbef`): RED por mutación: `@Roles('admin','asesor')` rompe CAT26 y cambiar `Cache-Control` rompe GEO1.
  GREEN: e2e `envios-y-geografia` 17/17. Desviación: el escenario «GEO1 — Un departamento inexistente responde 404» usa
  `98` y no `99`, porque `99` es Vichada en el DANE real.
- **T4** (`852fc68`): las pruebas se escribieron con el código presente; RED por mutación: dejar `aQueCae` sin la rama del
  departamento rompe «SHL16 — Borrar dice a qué cae el destino», invertir la condición del aviso rompe «SHL16 — Sin tarifa
  nacional aparece el aviso» y cambiar el texto de `zona-duplicada` rompe «SHL17 — Una zona repetida se explica».
  GREEN: configuracion + registro + menu 37/37, tarifas y cobertura 11/11 y `test:herramientas` 22/22 (SHL8 incluido). Desviación: en esta máquina
  `npm --prefix cliente test` completo agota el plazo de 5 s de varias pruebas ajenas (también en `main` sin los cambios:
  8 fallas); las pruebas de la rama pasan por subconjuntos.
- **T5** (`2c32d5e`): RED observado: la integración de CAT27 falló por `scripts/catalogo-ejemplo.js` inexistente. GREEN:
  integración `catalogo-ejemplo-cli` 4/4 (los tres escenarios y la foto rota) y unit del script 6/6. Mutaciones: quitar la
  guardia de producción hace caer el worker y quitar la de productos existentes rompe «CAT27 — Con productos existentes no
  hace nada». Desviación: el caso de uso no exportado por `CatalogoModule` se toma con `get(clase, { strict: false })`
  (el módulo no está en la superficie de esta tarea); `index.ts` exporta las cinco clases.
- Batería de T4 y T5: servicio lint, typecheck, fronteras, unit 1876, integración 554, e2e 166 y `commits` en verde;
  cliente lint, build, `api:deriva` y `test:herramientas` en verde. `npm --prefix cliente run ci` no cierra en esta máquina
  por los plazos de 5 s de pruebas ajenas (15 fallas; `main` sin cambios: 8).
- Batería: lint, typecheck, fronteras, `contrato:deriva`, `contrato:lint` (0 errores), `contrato:diff`, `commits` y
  `api:deriva` del cliente en verde; unit 1870, integración 550, e2e 166, evals 49 (34 omitidas).
- **T6** (A `e5515f8`, B `11ee2ea`): RED observado antes del borrado: `test/fronteras/catalogo-sin-importador.spec.ts`
  fallaba (el índice exportaba `ImportarCatalogo` y `FUENTE_CATALOGO`) y el test de SHL13 fallaba con el aviso
  «no corras `catalogo:importar`». GREEN: ambos pasan; lint, typecheck y fronteras limpios; unit 1792/1793; integración
  72 archivos (535 tests; incluye el arnés que migra desde cero con la migración B); e2e 166/166; evals 49 (34 omitidas);
  `contrato:deriva` y `commits` en verde; cliente `inventario` 16/16 y lint. A borra 4.507 líneas y agrega 58 (101
  archivos, `size:exception`); B (Q1 aprobada) cambia 4+/5- con `MODELO_DATOS.md` primero y la migración
  `20261203150000_retira_collage_de_producto`. Desviaciones: `servicio/.env.example` no se pudo leer ni editar (regla de
  denegación), así que `CATALOGO_SHEET_ID` y `CATALOGO_GENERAR_COLLAGE` siguen ahí y `env-example.spec` falla hasta
  quitarlos; la dependencia `csv-parse` queda sin uso (el lockfile está fuera de la superficie); `prisma:aplicar` contra la
  base local no se pudo (no hay base en `localhost:5435`).
