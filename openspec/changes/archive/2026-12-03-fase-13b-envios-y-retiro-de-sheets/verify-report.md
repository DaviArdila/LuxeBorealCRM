# Verify report: Fase 13b — Tarifas, cobertura y retiro de Google Sheets

- Fecha: 2026-12-03 · Spec aprobada por el dueño el 2026-12-03 (P79, P83; Q1 aprobada)
- Change: `openspec/changes/archive/2026-12-03-fase-13b-envios-y-retiro-de-sheets/`
- Guías de operación: [`catalogo.md`](../../../../docs/operacion/catalogo.md),
  [`cliente-back-office.md`](../../../../docs/operacion/cliente-back-office.md) y
  [`configuracion-del-negocio.md`](../../../../docs/operacion/configuracion-del-negocio.md)

## ¿Se cumplió el objetivo?

Sí en código; queda pendiente la prueba `[manual]` del dueño (ver el final). Las siete tareas (T1-T7) quedan `[x]`.

| Criterio de salida | Cómo quedó probado |
|---|---|
| El dueño agrega una tarifa y la siguiente cotización la usa | integración `administracion-tarifas.spec.ts` y e2e `envios-y-geografia.e2e-spec.ts` (CAT24: la cotización a Pereira usa el rango nuevo) |
| Marca una zona sin cobertura y el bot no cotiza allí | integración `administracion-cobertura.spec.ts` y el e2e (CAT25: Leticia sin cobertura aunque Amazonas tenga tarifa) |
| `catalogo:importar` ya no existe y el repositorio no tiene código de Sheets | `test/fronteras/catalogo-sin-importador.spec.ts` (el índice no exporta `ImportarCatalogo` ni `FUENTE_CATALOGO`); el borrado de `e5515f8` |
| Un desarrollador carga el catálogo de ejemplo sin Sheets | integración `catalogo-ejemplo-cli.spec.ts` (CAT27) |

## Requisitos y escenarios

Cada escenario es un test nombrado `<ID> — <escenario>`.

| Requisito | Escenarios | Resultado | Dónde se prueba |
|---|---|---|---|
| CAT15 (modificado) Una sola validación de producto, sin importador | 2 | Pasa | unit `validar-producto.spec.ts`; el tercer escenario («El importador rechaza las mismas filas») se retiró con el importador |
| CAT23 Validación de una tarifa | 5 | Pasa | unit `validar-tarifa.spec.ts` |
| CAT24 Administrar tarifas | 5 | Pasa | integración `administracion-tarifas.spec.ts` (Postgres; incluye dos escrituras simultáneas del mismo destino); e2e `envios-y-geografia.e2e-spec.ts` |
| CAT25 Administrar zonas sin cobertura | 4 | Pasa | integración `administracion-cobertura.spec.ts`; e2e `envios-y-geografia.e2e-spec.ts` |
| CAT26 Permisos de tarifas y cobertura | 1 | Pasa | e2e `envios-y-geografia.e2e-spec.ts` (sesiones reales de admin y asesor) |
| CAT27 Catálogo de ejemplo para desarrollo | 3 | Pasa | integración `catalogo-ejemplo-cli.spec.ts` (servidor de fotos falso, productos existentes, producción); unit del script |
| GEO1 Departamentos y ciudades | 3 | Pasa | e2e `envios-y-geografia.e2e-spec.ts` |
| SHL13 (modificado) «Productos» sin aviso del importador | 7 | Pasa | cliente `productos.component.spec.ts`, `registro.spec.ts` |
| SHL15 (modificado) Menú en dos grupos, con «Tarifas» y «Cobertura» | 3 | Pasa | cliente `menu-registro.spec.ts`, `app.routes.spec.ts`, `registro.spec.ts` |
| SHL16 Pantalla «Tarifas» | 5 | Pasa | cliente `tarifas.component.spec.ts` |
| SHL17 Pantalla «Cobertura» | 3 | Pasa | cliente `cobertura.component.spec.ts` |
| MED6 (modificado) Redimensionado solo en la subida | 2 | Pasa | integración `fotos-productos.spec.ts` (3000×2000 a 1600 de lado largo; 800×600 sin agrandar). El unit del importador `procesar-fotos.spec.ts` se retiró con él |
| CFG6 (modificado) `parametro` sin escenario del importador | 3 | Pasa | integración `configuracion.spec.ts`, `limpieza-parametro.spec.ts`, `textos-sin-parametro.spec.ts`; el escenario «El importador rechaza una clave de texto» se retiró |
| REMOVED IMP1-IMP15 y MED2-MED5, MED7-MED9 | 22 requisitos | Retirados | el código y los tests del importador se borraron en `e5515f8`; `catalogo-sin-importador.spec.ts` impide que reaparezca el contrato; `openspec/specs/` ya no los contiene |

## Tareas, commits y PR

| Tarea | Commit | PR (slice) | Revisión |
|---|---|---|---|
| T1 tarifas (CAT23, CAT24) | `c4873f0` | #159 | RDD assess: `medium` / `under_budget`, sin review nativa |
| T2 cobertura (CAT25) | `33587d1` | #159 | ídem |
| T3 API y geografía (CAT24-CAT26, GEO1) | `f6ddbef` | #159 | ídem |
| T4 cliente «Tarifas» y «Cobertura» (SHL15-SHL17) | `852fc68` | #160 | `medium` / `under_budget`, sin review nativa |
| T5 catálogo de ejemplo (CAT27) | `2c32d5e` | #160 | ídem |
| T6-A retiro del importador, de Sheets y del collage | `e5515f8` | el de este retiro y cierre (p5) | ver abajo |
| T6-B borra `clave_collage` y `fotos_hash` (Q1) | `11ee2ea` | ídem | escalada al ítem 1: review nativa aprobada y verificador independiente |
| T6 `csv-parse` fuera, skills al día | `734cfb5`, `327f075` | ídem | passive / mecánico |
| T7 guías, verify-report, deltas fusionados y archivo | commits de `fase-13b-p5-retiro` | ídem | passive en lo documental |

La 13b no exigía `judgment-day`. Los slices de #159 y #160 (p1 y p3) se evaluaron con `gentle-ai review assess`: `medium` / `under_budget`,
sin revisión nativa. **La migración de Q1 (`11ee2ea`) borra dos columnas con datos y es irreversible, así que se escaló
al ítem 1** (datos que no se pueden reconstruir). Resultado: review nativa con la lente de **riesgo aprobada** (lineage
`review-9e11827bbde38574`), con un único aviso informativo, R1-001 (borrado irreversible), aceptado por la decisión del
dueño en Q1; y un verificador independiente con **5/5 PASS**. Las columnas solo guardaban la clave del collage (apagado
desde la 08b) y el hash de enlaces del importador; la reversa es volver a crearlas vacías.

## Comandos ejecutados y resultado

| Comando | Resultado |
|---|---|
| `npm run lint`, `typecheck`, `fronteras` (servicio) | Verde |
| `npm test` (unit) | 1.792/1.793 en T6 (1.876 en T4-T5, antes de borrar los tests del importador); la falla pendiente es `env-example.spec` (ver desviación 6) |
| `npm run test:integracion` | 72 archivos, 535 tests en T6, incluido el arnés que migra desde cero con la migración B |
| `npm run test:e2e` | 166/166 |
| `npm run evals` | 49 pasan (34 omitidas) |
| `contrato:deriva`, `contrato:lint`, `contrato:diff` | Sin deriva, 0 errores, sin cambios incompatibles |
| `npm run commits` | Verde |
| `npm --prefix cliente run ci` | lint, build, `api:deriva` y `test:herramientas` (22) en verde; `npm --prefix cliente test` completo agota el plazo de 5 s de varias pruebas ajenas en esta máquina (ver desviación 5) |
| `npm run ci` en GitHub Actions | Verde en los PR #159 y #160 |

## Desviaciones respecto a la spec y por qué

1. **GEO1 usa el código `98`** para el departamento inexistente, no `99`: `99` es Vichada en el DANE real (T3).
2. **`validar-zona.ts` agregado** al dominio para que la cobertura valide sin duplicar la regla de CAT23 (T2).
3. **Los casos de uso del script `catalogo:ejemplo` se toman con `get(clase, { strict: false })`**, porque `CatalogoModule` no los exporta y el módulo no estaba en la superficie de T5 (CAT27).
4. **Mutaciones en lugar de RED clásico** en T1-T4: las pruebas se escribieron con el código presente y se comprobaron con mutaciones (`tasks.md`, «Evidencia»). En T5 y T6 sí se observó el RED.
5. **Plazos de 20 s en 4 pruebas del cliente** que agotaban los 5 s por defecto en esta máquina; `main` sin los cambios ya fallaba en 8 pruebas ajenas por el mismo motivo.
6. **`servicio/.env.example` lo editó el dueño** (el agente no puede leerlo ni editarlo por permisos): hasta quitar `CATALOGO_SHEET_ID` y `CATALOGO_GENERAR_COLLAGE`, `env-example.spec` falla.
7. **`csv-parse` se retiró en `734cfb5`**, después del borrado, porque el lockfile estaba fuera de la superficie de T6.
8. **`prisma:aplicar` contra la base local no se corrió** (no hay base en `localhost:5435`); la migración se probó desde cero en el arnés de integración.
9. **T6 supera las 400 líneas** (borra 4.507 y agrega 58 en 101 archivos): `size:exception` prevista en la propuesta, porque un retiro a medias no compila.

## Qué aprendimos que cambia las fases siguientes

- **Retirar código se pide con un test de fronteras.** `catalogo-sin-importador.spec.ts` falla si el índice vuelve a
  exportar lo retirado; es más barato que confiar en que nadie lo reintroduzca. Un retiro futuro (por ejemplo, el de un
  canal) debe llevar el suyo.
- **Una migración que borra columnas se escala al ítem 1 aunque el diff sea de 9 líneas.** Con RDD activo el assess da
  `medium` / `under_budget`; nombrar el ítem de riesgo al evaluar fue lo que activó la review nativa y el verificador. La
  13c (si toca esquema) debe hacer lo mismo.
- **Los archivos de entorno quedan fuera de lo que un agente puede editar.** `.env.example` y los `.env*` los edita el
  dueño; cualquier fase que agregue o quite variables debe listarlas en su `tasks.md` como paso `[manual]` y no dejar
  `env-example.spec` en rojo sin aviso.
- **Un script de desarrollo que necesita casos de uso que el módulo no exporta** los toma con `get(clase, { strict:
  false })`. Si la 13c necesita lo mismo, conviene exportarlos desde el módulo en su propia tarea en vez de repetir el
  atajo.
- **El cliente completo no cierra en esta máquina Windows por plazos de 5 s** (8 fallas ajenas en `main` sin los cambios). La 13c debe correr el cliente por subconjuntos y dejar dicho el resultado de CI, que sí corre
  en Linux.
- **Cada slice que toca la API regenera `cliente/src/app/api/`** (`api:generar`) en el mismo slice; la 13b lo cumplió y
  la 13c (stock) debe repetirlo.
- **`parametro` ya no tiene otro escritor que `configuracion`.** La 13c puede asumir que nada fuera de ese módulo la
  modifica.
- **La Fase 15 queda absorbida** y no hay fase pendiente de tarifas: lo que quede (reporte de `evento_fuera_cobertura`,
  carga masiva) se pedirá cuando el dueño lo necesite.

## Pendiente `[manual]` del dueño

1. Quitar `CATALOGO_SHEET_ID` y `CATALOGO_GENERAR_COLLAGE` de `servicio/.env.example` y de sus `.env` (y de las variables
   de Dokploy si existen).
2. Cargar las tarifas y zonas reales en «Bot → Tarifas» y «Bot → Cobertura»; preguntar por WhatsApp el envío a una ciudad
   con tarifa propia y a una sin cobertura.
3. Aplicar la migración `20261203150000_retira_collage_de_producto` en la base real (`npm run prisma:aplicar`) cuando se
   despliegue.

No bloquean el cierre en código; hasta que el dueño los haga, la fase está cerrada con esas pruebas pendientes.
