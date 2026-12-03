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

- [ ] **T1 — Tarifas (CAT23, CAT24 en el servicio).** `dominio/validar-tarifa.ts` con la regla de solape movida desde
  `validar-catalogo.ts` (D1); puerto `RepositorioEnvioAdmin` y su adaptador; `AdministrarTarifas` con el cerrojo por
  destino (D2). RED: unit de CAT23 e integración de CAT24 (incluida la cotización tras cada cambio y dos escrituras
  concurrentes). Ruta: inline.
- [ ] **T2 — Cobertura (CAT25 en el servicio).** `AdministrarCobertura` con `zona-duplicada` y `zona-invalida`. RED:
  integración de CAT25 con la cotización. Ruta: inline.
- [ ] **T3 — API y geografía (CAT24-CAT26, GEO1).** Controladores `tarifas`, `cobertura` y `geografia`, esquemas Zod,
  roles y contrato regenerado (`contrato:generar`, `contrato:deriva`, `contrato:lint`, `contrato:diff`). RED: e2e de
  CAT26, GEO1 y los errores RFC 9457. Ruta: inline.
- [ ] **T4 — Cliente: «Tarifas» y «Cobertura» (SHL16, SHL17, SHL15).** Cliente HTTP regenerado, las dos pantallas y sus
  entradas en el grupo «Bot». RED: tests de componente de SHL16, SHL17 y del SHL15 modificado. Ruta: inline.
- [ ] **T5 — Catálogo de ejemplo (CAT27).** `datos-desarrollo/catalogo/ejemplo.json` generado desde los CSV actuales,
  `scripts/catalogo-ejemplo.ts` y `npm run catalogo:ejemplo` (D6); `datos-desarrollo/README.md` al día. RED: integración
  de CAT27 con un servidor de fotos falso. Ruta: inline.
- [ ] **T6 — Retiro del importador, de Sheets y del collage (D5).** Borra el código, los tests, el comando, las variables
  y los CSV; quita el aviso de «Productos» (SHL13 modificado); `.env.example`, README y guías sin el importador; si el
  dueño aprobó Q1, migración propia que borra `clave_collage` y `fotos_hash` (`MODELO_DATOS.md` primero). RED: test de
  fronteras que exige que `catalogo` no exporte `ImportarCatalogo` ni `FUENTE_CATALOGO`, y test de SHL13 sin el aviso.
  Excepción de tamaño prevista.
- [ ] **T7 — Cierre.** Guía `docs/operacion/catalogo.md` con tarifas y cobertura; `docs/operacion/cliente-back-office.md`
  y `docs/operacion/configuracion-del-negocio.md` al día; `verify-report.md`; deltas fusionados en `openspec/specs/`
  (dominio nuevo `geografia`); change archivado; `docs/fases/README.md` y `docs/migracion/inventario.md` al día.
- [ ] **`[manual]` — Prueba del dueño (fuera del conteo de tareas).** Cargar las tarifas y zonas reales, preguntar por
  WhatsApp el envío a una ciudad con tarifa propia y a una sin cobertura. No bloquea el cierre en código.

## Evidencia

(Se llena al implementar: RED observado, GREEN, commit y CI de cada tarea.)
