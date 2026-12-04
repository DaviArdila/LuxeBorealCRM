# Design: Fase 13b — Tarifas, cobertura y retiro de Google Sheets

## Resumen

`catalogo` gana la escritura de `tarifa_estimada` y `zona_sin_cobertura` con su API de admin; `geografia` gana una
lectura HTTP para los selectores; el cliente gana «Tarifas» y «Cobertura» en el grupo «Bot». Después se borra el
importador entero. **Sin cambios de esquema**, salvo que el dueño apruebe borrar `clave_collage` y `fotos_hash` (Q1).

```
 Cliente Angular (área configuracion, grupo «Bot»)
        │  cliente HTTP generado (ADR-0022)
        ▼
 catalogo/interfaz  tarifas.controller · cobertura.controller     geografia/interfaz  geografia.controller
        │                                                              │
 catalogo/aplicacion  AdministrarTarifas · AdministrarCobertura   (REPOSITORIO_GEOGRAFIA, ya existe)
        │
 catalogo/dominio  validar-tarifa (CAT23)     puertos/  RepositorioEnvioAdmin
        │
 infraestructura/  repositorio-envio-admin-prisma ──▶ PostgreSQL
```

## Campos que se administran

Todos existen en `schema.prisma`.

| Tabla | Campo | Regla | Lo usa el bot para |
|---|---|---|---|
| `tarifa_estimada` | `departamento_id`, `ciudad_id` | Nacional (ambos vacíos), departamento o ciudad de ese departamento | Elegir la más específica (CAT8) |
| | `peso_min_g`, `peso_max_g` | ≥ 0; máximo vacío = sin tope; sin solapes por destino | Calzar el peso facturable (CAT6) |
| | `rango_min_cop`, `rango_max_cop` | Enteros > 0, mínimo ≤ máximo | El rango que dice el bot, ya formateado (CAT10, R1, R2) |
| | `dias_min`, `dias_max` | Enteros ≥ 0, mínimo ≤ máximo | Los días de entrega |
| | `contraentrega_disponible` | Booleano | Si ofrece contra entrega (CAT10) |
| `zona_sin_cobertura` | `departamento_id`, `ciudad_id` | Departamento entero o ciudad de ese departamento; única (`NULLS NOT DISTINCT`) | Excluir el destino antes de buscar tarifa (CAT7) |
| | `motivo` | Opcional, hasta 120 caracteres | Solo para el admin; el bot no lo dice |

## Módulos tocados y dependencias

| Módulo | Cambio | Importa (solo lo exportado) |
|---|---|---|
| `catalogo` | Escritura de tarifas y cobertura; se borra el importador | `geografia` (`REPOSITORIO_GEOGRAFIA`), `usuarios`, `plataforma/{prisma,errores}` |
| `geografia` | Controlador de solo lectura (GEO1) | `usuarios` (`Roles`, `DocumentarRutaDeAdmin`) |
| `medios` | Se borran `descarga-drive` y `collage` | — |
| `plataforma/config` | Se borran `CATALOGO_SHEET_ID` y `CATALOGO_GENERAR_COLLAGE` | — |
| `cliente` | Pantallas en el área `configuracion` y dos entradas más en el grupo «Bot» | API generada |

## Decisiones

### D1 — Una sola validación de tarifa (CAT23)

`dominio/validar-tarifa.ts` es una función pura que recibe la tarifa tipada y las franjas existentes de su destino (sin
la propia, al editar) y devuelve errores por campo. La regla de solape es la de hoy (`seSolapan` de
`validar-catalogo.ts`: extremos incluidos y máximo vacío como infinito) y se mueve aquí antes de borrar el importador. La
pertenencia de la ciudad al departamento se comprueba con `REPOSITORIO_GEOGRAFIA` en el caso de uso, no en el dominio.

### D2 — Sin solapes aunque dos admins guarden a la vez

Crear y editar corren en una transacción que primero toma `pg_advisory_xact_lock` con una clave derivada del destino
(`departamento_id`, `ciudad_id`, con un valor fijo para lo vacío), después lee las franjas de ese destino, valida y
escribe. Dos escrituras del mismo destino se ordenan; las de destinos distintos no se bloquean. Alternativa descartada:
una restricción de exclusión de Postgres sobre rangos, que exige `btree_gist` y cambia el esquema.

### D3 — La cotización no tiene caché

`CotizarEnvio` lee `tarifa_estimada` y `zona_sin_cobertura` de la base en cada llamada (`repositorio-envio-prisma.ts`),
así que no hay nada que invalidar: el cambio rige en la siguiente cotización. Si en el futuro se agrega una caché, esta
fase deja los casos de uso como el único punto de escritura donde invalidarla.

### D4 — Geografía por código, nunca por texto

El cliente elige departamento y ciudad con selectores alimentados por GEO1 y manda códigos DANE. Desaparece la
resolución de nombres del importador (IMP9) y con ella el riesgo de adivinar un lugar. Las listas de GEO1 se ordenan por
nombre con `localeCompare('es')` y se responden con `Cache-Control: private, max-age=3600`: el catálogo DANE solo cambia
con la semilla.

### D5 — Retiro del importador

| Archivo o pieza | Motivo |
|---|---|
| `catalogo/aplicacion/importar-catalogo.ts`, `procesar-fotos.ts`, `resolver-geografia-importacion.ts` y sus tests | Importador |
| `catalogo/dominio/validar-catalogo.ts` (lo de tarifas ya pasó a `validar-tarifa.ts`, lo de producto a `validar-producto.ts` en la 13a) | Importador |
| `catalogo/puertos/fuente-catalogo.ts`, `repositorio-importacion.ts` | Importador |
| `catalogo/infraestructura/fuente-catalogo-sheets.ts`, `fuente-catalogo-directorio.ts`, `descarga-drive.ts`, `csv.ts`, `repositorio-importacion-prisma.ts` y sus tests | Importador |
| `medios/aplicacion/collage.ts` | Collage (IMP15, MED8, MED9) |
| `scripts/importar-catalogo.ts` y su test, su entrada en `scripts/cli.ts` y `npm run catalogo:importar` | Comando |
| `test/integracion/catalogo/importar-catalogo-cli.spec.ts`, `fuente-catalogo-directorio.spec.ts` y lo de `test/fixtures/catalogo/` que solo usen esos tests | Tests del importador |
| `CATALOGO_SHEET_ID`, `CATALOGO_GENERAR_COLLAGE` en `esquema.ts` y `.env.example` | Configuración del importador |
| Los `.csv` y `complemento.sql` de `servicio/datos-desarrollo/catalogo/` | Pasan a `ejemplo.json` (D6) |
| El aviso de «no correr el importador» de la pantalla «Productos» y de la guía | Ya no hay importador |

Un test de fronteras exige que `catalogo` no exporte `ImportarCatalogo` ni `FUENTE_CATALOGO`. Si el dueño aprueba Q1, una
migración propia borra `producto.clave_collage` y `producto.fotos_hash`, y `MODELO_DATOS.md` se actualiza antes que
`schema.prisma`.

### D6 — Catálogo de ejemplo con los casos de uso (CAT27)

`scripts/catalogo-ejemplo.ts` arma el contenedor de Nest en modo aplicación (sin HTTP), lee
`datos-desarrollo/catalogo/ejemplo.json` (productos con sus enlaces de fotos y ángulos, tarifas y zonas por código DANE) y
llama a `CrearProducto`, `SubirFoto`, `EditarProducto`, `AdministrarTarifas` y `AdministrarCobertura`. Las fotos se bajan
con `fetch` simple (enlaces públicos de Wikimedia, sin Drive), con plazo de 15 s y 10 MB. Así el ejemplo pasa por las
mismas validaciones que la interfaz y no queda un segundo camino de escritura. El JSON se genera una vez desde los CSV
actuales y se revisa a mano; las categorías y el stock de `complemento.sql` no se pasan (P83, 13c).

## Endpoints

Todos bajo `/api/v1`, con cookie de sesión y encabezado CSRF en las mutaciones, solo `admin`. Errores RFC 9457.

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /catalogo/tarifas` | — | `200 [{ id, departamento?{id,nombre}, ciudad?{id,nombre}, pesoMinG, pesoMaxG, rangoMinCop, rangoMaxCop, diasMin, diasMax, contraentregaDisponible }]` | — |
| `POST /catalogo/tarifas` | `departamentoId?`, `ciudadId?`, `pesoMinG`, `pesoMaxG?`, `rangoMinCop`, `rangoMaxCop`, `diasMin`, `diasMax`, `contraentregaDisponible` | `201` tarifa | `422 tarifa-invalida` |
| `PUT /catalogo/tarifas/{id}` | el mismo cuerpo | `200` tarifa | `404 tarifa-no-encontrada`, `422 tarifa-invalida` |
| `DELETE /catalogo/tarifas/{id}` | — | `204` | `404 tarifa-no-encontrada` |
| `GET /catalogo/cobertura` | — | `200 [{ id, departamento{id,nombre}, ciudad?{id,nombre}, motivo? }]` | — |
| `POST /catalogo/cobertura` | `departamentoId`, `ciudadId?`, `motivo?` | `201` zona | `409 zona-duplicada`, `422 zona-invalida` |
| `DELETE /catalogo/cobertura/{id}` | — | `204` | `404 zona-no-encontrada` |
| `GET /geografia/departamentos` | — | `200 [{ id, nombre }]` | — |
| `GET /geografia/departamentos/{id}/ciudades` | — | `200 [{ id, nombre }]` | `404 departamento-no-encontrado` |

## Configuración nueva

Ninguna. Se borran `CATALOGO_SHEET_ID` y `CATALOGO_GENERAR_COLLAGE`. Comando nuevo: `npm run catalogo:ejemplo` (solo
desarrollo); se retira `npm run catalogo:importar`.

## Eventos de dominio

Ninguno.

## Cliente

- Rutas `/configuracion/tarifas` y `/configuracion/cobertura` dentro del área `configuracion` (D7 de la 13a: las
  pantallas viven allí y el menú las muestra en «Bot»).
- La ventana de una tarifa tiene un selector de alcance (Nacional, Departamento, Ciudad) que muestra u oculta los
  selectores de lugar; el peso se edita en gramos y se muestra en kilos.
- La confirmación de borrado calcula a qué cae el destino con la lista ya cargada (misma regla que CAT8: departamento y
  luego nacional); es solo un texto de ayuda, el servidor no depende de él.
- Montos con `Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })`.

## Pruebas

| Nivel | Qué cubre |
|---|---|
| Unit | `validar-tarifa` (rangos, solapes, máximo vacío), orden de la lista, el «cae a» del cliente |
| Integración (Postgres real) | Repositorio admin de envíos, cerrojo por destino con dos escrituras concurrentes, zona duplicada por `NULLS NOT DISTINCT`, cotización después de cada cambio (CAT24, CAT25), el comando de ejemplo con un servidor de fotos falso |
| e2e (Supertest) | Rutas, roles, CSRF y errores RFC 9457 de tarifas, cobertura y GEO1 |
| Cliente (Vitest + jsdom) | SHL16, SHL17 y los SHL13 y SHL15 modificados |

## ADR

No hace falta uno nuevo. ADR-0015 ya decidió que la base es la fuente de verdad; D2 elige un mecanismo sin cambiar el
esquema.
