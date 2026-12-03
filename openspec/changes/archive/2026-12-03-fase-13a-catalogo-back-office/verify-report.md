# Verify report: Fase 13a — Productos y fotos en el back office

- Fecha: 2026-12-03 · Spec aprobada por el dueño el 2026-12-03 (P79, P80, P83)
- Change: `openspec/changes/archive/2026-12-03-fase-13a-catalogo-back-office/`
- Guías de operación: [`catalogo.md`](../../../../docs/operacion/catalogo.md) y
  [`cliente-back-office.md`](../../../../docs/operacion/cliente-back-office.md)

## ¿Se cumplió el objetivo?

Sí en código; queda pendiente la prueba `[manual]` del dueño (ver el final). Las ocho tareas (T1-T8) quedan `[x]`.

| Criterio de salida | Cómo quedó probado |
|---|---|
| El dueño crea un producto, le sube fotos, lo activa y el bot lo ofrece en el siguiente mensaje | e2e `catalogo-punta-a-punta.e2e-spec.ts` (CAT18: crear, subir foto y activar por la API; catálogo compacto y ficha del bot con el precio formateado) |
| Edita el precio y el bot lo usa | `edicion-productos.spec.ts` (CAT18, caché invalidada y ficha nueva) |
| Dos ediciones a la vez: la segunda se rechaza | `edicion-productos.spec.ts` y e2e (CAT17, `409 producto-modificado`); `productos.component.spec.ts` (SHL13, aviso y «Recargar producto») |
| Un asesor no puede editar | e2e `catalogo-productos.e2e-spec.ts` (CAT21, `403`); `productos.component.spec.ts` (SHL13, sin controles) |

## Requisitos y escenarios

Cada escenario es un test nombrado `<ID> — <escenario>`.

| Requisito | Escenarios | Resultado | Dónde se prueba |
|---|---|---|---|
| CAT15 Una sola validación | 3 | Pasa | unit `validar-producto.spec.ts`, `validar-catalogo.spec.ts` (el importador rechaza las mismas filas) |
| CAT16 Crear un producto | 3 | Pasa | integración `administracion-productos.spec.ts` (Postgres); e2e `catalogo-productos.e2e-spec.ts` |
| CAT17 Editar con bloqueo optimista | 5 | Pasa | integración `edicion-productos.spec.ts`; e2e `catalogo-productos.e2e-spec.ts` |
| CAT18 La escritura invalida la caché del bot | 3 | Pasa | integración `edicion-productos.spec.ts`, `administracion-productos.spec.ts`, `fotos-productos.spec.ts` (Postgres, Redis y MinIO reales); e2e `catalogo-punta-a-punta.e2e-spec.ts` |
| CAT19 Subir una foto | 5 | Pasa | integración `fotos-productos.spec.ts`; e2e `catalogo-productos.e2e-spec.ts` (incluido `413`) |
| CAT20 Ordenar, marcar y borrar fotos | 4 | Pasa | integración `fotos-productos.spec.ts`; e2e `catalogo-productos.e2e-spec.ts` |
| CAT21 Permisos | 3 | Pasa | e2e `catalogo-productos.e2e-spec.ts` (sesiones reales de admin y asesor) |
| CAT22 Listado y búsqueda | 4 | Pasa | e2e `catalogo-productos.e2e-spec.ts` |
| SHL13 Pantalla «Productos» | 7 | Pasa | cliente `productos.component.spec.ts`, `registro.spec.ts` |
| SHL14 Fotos del producto | 4 | Pasa | cliente `galeria-fotos.component.spec.ts`, `productos.component.spec.ts` |
| SHL15 Menú en dos grupos | 3 | Pasa | cliente `shell/menu-registro.spec.ts`, `app.routes.spec.ts`, `registro.spec.ts` |
| SHL11 (modificado) Configuración en el grupo «Bot» | 6 | Pasa | cliente `menu-registro.spec.ts`, `app.routes.spec.ts`, `registro.spec.ts` y los componentes de Horario, Envíos y Gasto del LLM |
| MED6 (modificado) Redimensionado en la subida | 2 | Pasa | unit `procesar-fotos.spec.ts` (importador); integración `fotos-productos.spec.ts` (subida) |

## Tareas, commits y PR

| Tarea | Commit | PR (slice) | Revisión |
|---|---|---|---|
| T1 validación y creación (CAT15, CAT16) | `cc17c44` | #154 (p1) | RDD assess: `medium` / `under_budget`, sin review nativa |
| T2 edición, activación y caché (CAT17, CAT18) | `02af8ef` | #154 (p1) | ídem |
| T3 fotos (CAT19, CAT20, MED6) | `f4f864e` | #155 (p2) | ídem |
| T4 API de productos y fotos (CAT21, CAT22) | `69f7e1f` | #156 (p3) | ídem |
| T5 área Inventario y «Productos» (SHL13) | `baf94d8` | #157 (p4) | ídem |
| T6 galería de fotos (SHL14) | `27f6fa5`, `da3b19a` | #157 (p4) | ídem |
| T7 menú en dos grupos (SHL15, SHL11) | `76b99e1` | #157 (p4) | ídem |
| Ajuste del test de carrera de dos subidas | `c850e47` | #157 (p4) | ídem |
| T8 e2e de punta a punta, guía, deltas, cierre | commits de `fase-13a-p6-cierre` | el de este cierre | passive en lo documental; el e2e es solo un test |

La 13a no exigía `judgment-day`. Según el flujo vigente, cada slice se evaluó con `gentle-ai review assess` y dio
`medium` / `under_budget` en todos: la evaluación nativa no pidió revisión y no se corrió ninguna. Ninguna tarea nombró
un ítem de alto riesgo, así que tampoco hubo verificador independiente.

## Comandos ejecutados y resultado

Resultados de cada tarea (ver `tasks.md`, «Evidencia») y la corrida de cierre:

| Comando | Resultado |
|---|---|
| `npm run lint`, `typecheck`, `fronteras` (servicio) | Verde |
| `npm test` (unit) | 1.852 tests al cerrar T4 |
| `npm run test:integracion` | 534 tests al cerrar T4; `prompts-build` falla solo en Windows (conocido) |
| `npm run test:e2e` | Cierre: 149 tests (13 archivos) en verde con `npx vitest run --project e2e --no-file-parallelism`. La corrida en paralelo de `npm run test:e2e` en esta máquina Windows dio 15 fallas por tiempo (20 s) y por Postgres/Redis que no respondían, en archivos que esta fase no toca; en serie pasan todos |
| `npm run evals` | Verde al cerrar T4 |
| `contrato:deriva`, `contrato:lint`, `contrato:diff` | Sin deriva, 0 errores, sin cambios incompatibles |
| `npm --prefix cliente run ci` | Al cerrar T7: lint, 224 tests, 22 de herramientas, build y `api:deriva` en verde |
| `npm run lint`, `typecheck` (cierre) | Verde |
| `npm run commits` | Verde en el rango de la rama de cierre |
| `npm run ci` en GitHub Actions | Verde en los PR #154-#157 |

## Desviaciones respecto a la spec y por qué

1. **Los errores de dominio son uniones** `{ ok: false, razon }`, como en el asistente (`AdministrarCasos`); el mapeo a RFC
   9457 vive en los controladores (T1, T4).
2. **UUID v7 propio.** No había un generador en el código; `generar-uuid-v7.ts` lo arma con la hora del `Clock` (T3).
3. **El `@Body` de la subida no lleva esquema de zod**, porque taparía el multipart del contrato; `angulo` se valida con
   `safeParse` (T4). Nueve códigos nuevos en `catalogo-codigos.ts`: los ocho de la spec y `orden-fotos-invalido`.
4. **Foto inexistente → `producto-no-encontrado`** en las rutas de fotos (CAT19, T4).
5. **El `422` por campo** llega con `problema: 'valor'` redactado; el motivo de cada campo sale del `detail`
   (`campo: motivo`) (T5, R14).
6. **Sin porcentaje de subida:** el cliente HTTP generado no reporta progreso; cada archivo muestra «Subiendo…», «Lista» o su
   error (T6).
7. **El orden de las fotos se cambia con botones** («Mover antes/después»), no arrastrando (T6).
8. **El ángulo se elige con un menú** y la entrada de archivos se crea en código, por la prueba SHL8 de `herramientas/` (T6).
9. **«Editar» lee el producto con `obtenerProducto`** para traer `actualizado` y las fotos (T5).
10. **Test de carrera de dos subidas corregido en `c850e47`:** dependía del intercalado de las dos peticiones; ahora prueba el
    invariante (queda un único objeto neto y solo se borra lo que se guardó) sin suponer quién llega primero.
11. **Mutaciones en lugar de RED clásico** en T1, T3 y T4: los tests se escribieron con el código presente y se comprobaron
    con mutaciones (documentado por tarea en `tasks.md`).
12. **El e2e de T4 usa el almacenamiento en memoria**; el de CAT18 de punta a punta también, y comprueba la caché del bot con
    el catálogo caliente antes de crear el producto.

## Qué aprendimos que cambia las fases siguientes

- **Un cambio del contrato exige regenerar `cliente/src/app/api/` en el mismo slice.** `npm run api:deriva` compara el
  cliente generado con `openapi/openapi.json` y rompe el CI del cliente si difieren. Cada slice que toque la API (`contrato:generar`)
  debe incluir `npm --prefix cliente run api:generar`; la 13b (tarifas y zonas) y la 13c (stock) lo van a necesitar.
- **La 13b debe retirar el aviso del importador.** La pantalla «Productos» muestra «Desde ahora los productos se administran
  aquí; no corras `catalogo:importar`» y `docs/operacion/catalogo.md` lo repite. Al borrar el importador, la 13b quita ambos
  avisos, el comando `catalogo:importar` de `CLAUDE.md` y la tabla de comandos, y deja `catalogo:ejemplo` para desarrollo.
- **El motivo de un `422` por campo está en el `detail`,** no en `errores[].problema` (redactado como «valor» por R14). Una
  pantalla nueva con formularios (tarifas, zonas) debe leerlo de ahí, como `productos.component`.
- **Toda escritura que el bot lee debe invalidar su caché** (CAT18) y tolerar que Redis falle (el dato queda guardado, la copia
  vieja caduca en 5 minutos). La 13b y la 13c lo repiten con tarifas, coberturas y stock.
- **Una prueba de concurrencia no puede depender del intercalado** de las peticiones: pruebas con invariantes, no con orden.
- **Con RDD activo, cada slice dio `medium` / `under_budget`:** una fase de escritura en ~400 líneas por slice no activa la
  review nativa. Si la 13b toca borrado de datos o el retiro del importador, conviene nombrar el ítem de riesgo (contratos
  que otros consumen) al evaluar.

## Pendiente `[manual]` del dueño

Crear un producto real en el back office, subirle sus fotos, activarlo y preguntar por él por WhatsApp. No bloquea el cierre
en código; hasta que el dueño la haga, la fase está cerrada con esa prueba pendiente.
