# CLAUDE.md

Guía para Claude Code (y para cualquier persona) al trabajar en este repositorio.

## Qué es este repo

**LuxeBorealCRM**: reescritura en NestJS del prototipo `../ChatLuxeCRM` (bot de WhatsApp con LLM,
traspaso a humano en Chatwoot, leads, catálogo), más el CRM de inventario y ventas. `SPEC.md` es el
**qué**; este archivo es el **cómo** del día a día. Las convenciones de código están en la skill
`luxeboreal-arquitectura` y el método de fases en la skill `luxeboreal-fases`; no se repiten aquí.

## Estado

Hay código en `servicio/` (servidor NestJS) y `cliente/` (back office Angular), y las fases avanzan de una en una. El estado de cada fase vive **solo** en
`docs/fases/README.md` — no se copia en este archivo ni en el README.

## Orden de lectura

0. Sesión nueva o en la nube: el estado vive en `docs/fases/README.md`, `odd/tasks/` y `git`/`gh`; los límites de
   la nube, en «Trabajo en la nube» más abajo.
1. `SPEC.md` — qué es, principios, índice de reglas invariantes (R1-R16).
2. `docs/fases/README.md` — hoja de ruta y fase actual.
3. El change activo de la fase en curso, `openspec/changes/fase-NN-<nombre>/` (proposal, specs,
   design, tasks).
4. `openspec/specs/` — las specs de los dominios que toca la fase (comportamiento vigente).
5. `docs/adr/` — por qué las cosas son como son.
6. Si hace falta contexto del prototipo: `docs/analisis/01-analisis-chatluxecrm.md` y
   `docs/migracion/inventario.md` antes de abrir `../ChatLuxeCRM`.
7. Si el trabajo no es una fase (mantenimiento, mejoras puntuales): `odd/tasks/<nombre>.md` —
   tareas ODD fuera del ciclo de fases.

## Mapa de documentación

Qué pregunta responde cada documento:

| Qué | Dónde |
|---|---|
| Visión, qué es el proyecto, reglas invariantes | `SPEC.md` |
| Reglas de negocio vigentes por dominio | `openspec/specs/` |
| Por qué se decidió algo | `docs/adr/` |
| Contrato de la API y su documentación interactiva | `openapi/openapi.json` + Scalar en `/docs` |
| Qué hacer si algo falla en producción | `docs/operacion/` (desde la Fase 09) |
| Cómo cambiar el estilo del bot sin desplegar | `docs/operacion/estilo-del-bot.md` |
| Qué avisos le llegan al asesor por Telegram y cómo abrir la conversación | `docs/operacion/avisos-al-asesor.md` |
| Qué pasa si el bot dice un monto sin rastro y cómo correr las evals reales | `docs/operacion/dinero-sin-rastro-y-evals-reales.md` |
| Cómo crear usuarios, cuánto dura una sesión y qué hacer si alguien queda bloqueado | `docs/operacion/usuarios-y-sesiones.md` |
| Cómo cambiar el horario, el recargo, el factor volumétrico y el techo del LLM sin desplegar | `docs/operacion/configuracion-del-negocio.md` |
| Cómo crear y editar productos y sus fotos desde el back office | `docs/operacion/catalogo.md` |
| Cómo levantar el cliente del back office, qué hace cada pantalla y cómo agregar un área | `docs/operacion/cliente-back-office.md` |
| Qué expone cada módulo (puertos, casos de uso) | TSDoc en el código exportado |
| Historial de cambios publicados | `CHANGELOG.md` (generado desde Conventional Commits) |
| Investigación y evidencia detrás de una decisión | `docs/analisis/` |

Toda documentación humana (no los encabezados estructurales de OpenSpec) sigue la skill
`cognitive-doc-design`.

## Cómo se trabaja

- **Dos rutas, según el tipo de trabajo** (ambas con el flujo ODD de Gentle AI: explorar primero,
  tareas con seguimiento, TDD y un commit por unidad de trabajo):
  - **Fase del roadmap** (`docs/fases/README.md`): **nada se implementa sin una spec de fase
    aprobada por el usuario** (change de OpenSpec, ver «Flujo de trabajo»). Si una tarea no está en
    esa spec, se pregunta antes de hacerla.
  - **Trabajo fuera de fase** (arreglos, mejoras puntuales, mantenimiento): solo ODD, sin change de
    OpenSpec; el seguimiento va en `odd/tasks/<nombre>.md`. No necesita aprobación previa de una
    spec, pero sí la del usuario sobre el alcance cuando toca una regla de negocio, el esquema de
    datos o una decisión del dueño. Si el arreglo cambia un comportamiento ya especificado, se
    actualiza también la spec del dominio en `openspec/specs/` en el mismo commit.
- **Se trabaja una fase a la vez**, en el orden de `docs/fases/README.md`. No se adelanta trabajo de
  fases futuras "porque ya estamos aquí".
- **El prototipo es referencia, no fuente para copiar.** Se lee su código y sus tests para entender el
  comportamiento; se reescribe según la arquitectura nueva. Nunca se modifica `../ChatLuxeCRM` desde
  aquí.
- **El esquema de datos es lógica de negocio del usuario** (base: `schema.prisma:90` del prototipo;
  versión vigente: `MODELO_DATOS.md`). Se proponen cambios y se hacen preguntas; no se cambia sin su
  decisión explícita. Ningún dato del prototipo se migra (P7).
- **Antes de construir algo, revisar `docs/analisis/04-chatwoot-delegar-vs-construir.md`**: si
  Chatwoot Community ya lo hace, no se construye.
- **Decisión con alternativas reales → ADR** en `docs/adr/` (plantilla en su README), estado
  `propuesta` hasta que el usuario la acepte.
- **Preguntas pendientes** van a `docs/PREGUNTAS_ABIERTAS.md` con número; al resolverse se anota la
  respuesta y dónde quedó reflejada.
- Al cerrar una tarea: checklist de cierre de la skill `luxeboreal-arquitectura`.
- **Un commit por unidad de trabajo** (comportamiento + sus tests + su documentación juntos),
  Conventional Commits, sin atribución de IA ni líneas `Co-Authored-By`. Se trabaja en una rama de
  fase (`fase-NN-<nombre>`) o, fuera de fase, en una rama con prefijo del tipo (`fix/`, `chore/`,
  `docs/`), nunca directo en `main`. Nunca `.env`, tokens ni secretos. Push, PR y merge
  siguen la sección «Publicar y encadenar fases», que recoge la autorización vigente del usuario.

## Trabajo en la nube

Límites de una sesión remota (no cambian entre PRs; el estado de ramas y fases se lee de `git` y de
`docs/fases/README.md`, no se copia aquí):

- **Docker no arranca solo**: `dockerd > /tmp/dockerd.log 2>&1 &` y la batería completa corre. Sin Docker, se comparan
  las fallas contra `main` y se dejan dichas en el PR.
- **Node 22**: para agregar una dependencia, `npx -y npm@11 install <paquete>` (el npm 10 reescribe el lockfile).
- **`pre-push` sin Docker**: `git push --no-verify` solo con la justificación escrita en el PR.
- **Sin `.env`, secretos, `gentle-ai`, Engram, CodeGraph ni `../ChatLuxeCRM`**: usar `servicio/.env.example`,
  `docs/analisis/` y `docs/migracion/inventario.md`; `tasks.md` es la memoria.
- **Fallas conocidas que no son del cambio**: `test/integracion/agente/prompts-build.spec.ts` falla solo en Windows
  (`spawnSync npx ENOENT`); `EALLOWSCRIPTS` es ruido de la configuración local.

## Publicar y encadenar fases

Autorización vigente del usuario (2026-11-01, P82; reemplaza la del 2026-09-30): el agente trabaja en una rama
desde `main`, publica su trabajo en GitHub y verifica que el CI de GitHub Actions quede en verde, pero **no fusiona a
`main`** sin la revisión del dueño. Se sigue pidiendo confirmación para lo que no sea el flujo normal de una fase
(borrar ramas o historial, force-push a `main`, cambiar secretos o configuración del repo).

- **Ramas y PRs apilados.** Una rama por slice: `fase-NN-pK-<tema>` (K = 1, 2…), cada una sobre la
  anterior; el PR de cada rama apunta a la anterior y se reapunta a `main` cuando la anterior se fusiona
  (`stacked-to-main`, merge commit). Un PR no pasa de ~400 líneas de autoría salvo excepción escrita en el
  `tasks.md` de la fase.
- **Antes de cada push**, la batería completa en local, dentro de `servicio/`: `npm run lint`, `typecheck`,
  `fronteras`, `contrato:deriva`, `commits`, y los proyectos `unit`, `integracion`, `e2e` y `evals` de Vitest, no
  solo `unit`: un colaborador nuevo en una clase rompe los tests de integración que la construyen a mano. Si el
  cambio toca `cliente/`, también `npm --prefix cliente run ci`. Sin Docker, las fallas de Testcontainers/MinIO
  se distinguen contra `main` y se dejan dichas en el PR.
- **`npm run commits`** antes de empujar: encabezado y cuerpo de cada commit en ≤100 caracteres por línea
  (el hook `commit-msg` no siempre se ejecuta).
- **Después del push, verificar de verdad**: el PR abierto contra la base correcta, los checks de la cabeza
  (`npm run ci`) en verde y, tras fusionar, que el merge quedó en `main`. Si el CI falla se busca la causa
  raíz (log del job); «flake» no es causa y no se reintenta a ciegas. Ante un CI rojo se corrige y se vuelve a empujar
  hasta que quede en verde, y solo se detiene si no se encuentra la causa. Una rama de la cadena que cambia bajo
  otra se rebasa con `--force-with-lease` solo si es propia.
- **Fusionar**, cuando el dueño lo apruebe, con la cabeza exacta (`expectedHeadSha`) y solo con checks verdes.
- **Higiene de ramas.** GitHub borra la rama remota al fusionar (`delete_branch_on_merge` activo). Tras
  fusionar, el agente actualiza `main`, borra la rama local y su worktree con `git branch -d` (se niega si no está
  fusionada) y, de vez en cuando, repasa `git branch --merged origin/main`. Funciona porque se fusiona con merge
  commit; si se pasara a squash habría que mirar el upstream `gone`. Nunca se borra una rama no fusionada sin
  preguntar.
- **Encadenar fases.** Al cerrar una fase con éxito (verify-report, deltas fusionados, archivada, README de
  fases actualizado), se empieza la siguiente en su orden con su propia spec para aprobación. Se **detiene**
  y se avisa cuando la siguiente depende de algo que solo el usuario puede dar (VPS o dominio, tokens de
  Meta, un bot o un grupo, decisiones de negocio) o exige una revisión que no es automática (`judgment-day`
  en las fases 04, 05, 06 y 10); las tareas `[manual]` pendientes se listan al cerrar, no bloquean lo que no
  dependa de ellas.

## Flujo de trabajo (ecosistema Gentle-AI)

- **Idioma**: la convención del proyecto es español para nombres de dominio y documentación; los
  sufijos técnicos de NestJS van en inglés (skill `luxeboreal-arquitectura` §8). Los
  agentes/subagentes no cambian los artefactos a inglés.
- **Modelo híbrido (decisión del usuario, 2026-10-02).** Gentle AI 4.0.0 retiró SDD y OpenSpec: ya
  no existen los agentes ni las skills `sdd-*` ni el CLI `openspec`, y ODD es su único flujo. Este
  proyecto conserva la puerta de aprobación del dueño para las fases, así que: **ODD ejecuta todo**
  y **OpenSpec queda como formato de la spec de fase**, redactado a mano.
- **Fase = change de OpenSpec**: cada fase es `openspec/changes/fase-NN-<nombre>/` (proposal, specs,
  design, tasks, verify-report). El `tasks.md` del change hace de documento de seguimiento ODD de la
  fase (no se duplica en `odd/tasks/`); el método está en la skill `luxeboreal-fases`. Al archivar,
  los delta specs se fusionan a mano en `openspec/specs/`. Preflight de esta migración (actualizado 2026-10-02): pace
  **automático**, artefactos **híbridos** (OpenSpec en el repo + Engram, proyecto
  `luxeborealcrm` — correr las sesiones desde la raíz del repo; si la detección automática de
  proyecto falla, pasarlo explícito), estrategia de PR **`auto-chain`** con
  cadena `stacked-to-main`. Equivalencia de estados
  de `docs/fases/README.md`: `spec en revisión` ≈ proposal+specs+design+tasks redactados; `aprobada` ≈
  el usuario las aprueba; `en curso` ≈ implementación (cada tarea de `tasks.md` cierra con un commit de
  unidad de trabajo); `cerrada` ≈ `verify-report.md` + archivo del change (fusiona los delta specs en
  `openspec/specs/`).
- **TDD estricto**: por tarea, RED observado → GREEN → REFACTOR; runner Vitest (ESM, `npm test`),
  registrado en la spec de cada fase.
- **Entrega**: presupuesto de ~400 líneas cambiadas por PR (skills `work-unit-commits`,
  `chained-pr`); estrategia de cadena por defecto `stacked-to-main`; cada spec de fase declara sus
  slices. El presupuesto nunca se cumple borrando tests ni comentarios.
- **Review**: `gentle-ai review` nativo por cada commit de unidad de trabajo cuando RDD está
  activo; `judgment-day` (revisión ciega doble) obligatorio antes de cerrar las fases 04, 05, 06 y
  10.
- **Herramientas**: índice de skills en `.atl/skill-registry.md` (se regenera con la skill
  `skill-registry` tras cambios de skills); CodeGraph: indexar `../ChatLuxeCRM` para apoyar la
  escritura de specs de migración (quién llama a la máquina de estados, a `enviarMensaje`), y este
  repo una vez la Fase 00a cree código; Engram con claves de tema `luxeboreal/adr/<nnnn>` y
  `luxeboreal/fase-<nn>` como espejo de recuperación — los documentos del repo siguen siendo la
  fuente de verdad.

## Stack (ADR-0001, ADR-0002)

- Node.js LTS + TypeScript estricto, **NestJS 12** (ADR-0001, enmienda 2026-09-23). Un solo negocio
  (ADR-0006).
- **Prisma** sobre **PostgreSQL 16** (mismo servidor que Chatwoot, base y rol propios — ADR-001 del
  prototipo). Llaves UUID v7 (ADR-0007). Diseño en `MODELO_DATOS.md`.
- **Redis** + **BullMQ** (`@nestjs/bullmq`) para colas, debounce, locks, dedupe y cachés.
- **AI SDK** (`ai`) + `@ai-sdk/openai` y `@ai-sdk/anthropic` detrás de un puerto propio `LlmPort`: OpenAI y
  Anthropic directos (ADR-0029); por ahora solo `openai:gpt-6-luna` (principal) y `anthropic:claude-haiku-5-5`; `gpt-5.6-luna` se retiró.
- `zod` para validar configuración y payloads; `sharp` para imágenes; `nestjs-pino` para logs.
- **Vitest** (ESM, decisión 2026-09-23) + Supertest para e2e; Postgres y Redis reales en integración.
- Observabilidad inicial: logs JSON a stdout, Sentry (plan gratis), Uptime Kuma, tabla `uso_llm`.
- Docker Compose para desarrollo (`servicio/docker-compose.yml`); Dokploy en el VPS para producción.
  **Chatwoot** como plataforma de canales, historial y bandeja humana (ADR-0005): lo que ya hace no se
  construye.

## Repositorio

Repo git **propio** (`git init` el 2026-09-22), publicado en GitHub (`DaviArdila/LuxeBorealCRM`). La carpeta
vive dentro del repo del home del usuario (`C:\Users\ASUS`): usar siempre `git -C` o la raíz de este
repo, nunca comandos que afecten al repo padre. `.kilo/` es de otra herramienta y está ignorado.

## Estructura (ADR-0023)

Dos aplicaciones hermanas, cada una con su `package.json`, su lockfile, sus dependencias y su propio `ci`:

| Carpeta | Qué es |
|---|---|
| `servicio/` | El servidor NestJS: `src/`, `test/`, `prisma/`, `scripts/`, su configuración, `.env.example`, `docker-compose.yml` (Postgres, Redis y MinIO para `start:dev`) y las herramientas del repositorio (commitlint, secretos, changelog, lint y diff del contrato) |
| `cliente/` | El back office Angular, con la generación y deriva de su cliente HTTP y sus pruebas de herramientas |
| `openapi/` | El contrato entre los dos: lo genera el servicio y lo consume el cliente |
| `infra/chatwoot/` | Chatwoot local y sus scripts; ahí irá la composición de producción (09b) |
| Raíz | Documentación y specs del producto, configuración de Git y GitHub, y un `package.json` **sin dependencias** que encadena las dos aplicaciones |

Regla: lo que solo una aplicación usa vive dentro de ella; lo que abarca las dos o el repositorio entero vive en la
raíz. La raíz nunca declara dependencias. El `.env` local es `servicio/.env`.

## Comandos

**Raíz** (desde la raíz del repositorio):

| Comando | Qué hace |
|---|---|
| `npm run instalar` | Instala las dependencias de `servicio/` y de `cliente/` con `npm ci`, cada una desde su lockfile y sin modificarlo (para agregar un paquete: `npm --prefix <app> install <paquete>`) |
| `npm run ci` | Secuencia completa, la que invoca `.github/workflows/ci.yml`: `ci` del servicio, `ci` del cliente y `auditoria:cliente` |
| `npm run auditoria:cliente` | Auditoría de dependencias del cliente con la herramienta del servicio y las excepciones de `cliente/auditoria-excepciones.json` |

**Servicio** (dentro de `servicio/`, o desde la raíz con `npm --prefix servicio run <comando>`), confirmados en las
Fases 00a, 00b y 01:

| Comando | Qué hace |
|---|---|
| `npm run start:dev` | Levanta la aplicación en modo desarrollo (`nest start --watch`) |
| `npm run build` | Compila a `dist/` con `tsc` (`nest build`) |
| `npm run prisma:generar` | Genera el cliente Prisma en `src/plataforma/prisma/generado/` (también corre en `postinstall`) |
| `npm run prisma:migrar` | `prisma migrate dev`: crea y aplica una migración nueva a partir de `prisma/schema.prisma` (desarrollo) |
| `npm run prisma:aplicar` | `prisma migrate deploy`: aplica las migraciones pendientes sin generar una nueva (CI, producción) |
| `npm run semilla:geografia` | Siembra `departamento`/`ciudad` desde `prisma/datos/divipola.json` (catálogo DANE); idempotente |
| `npm run catalogo:ejemplo` | Carga el catálogo de ejemplo (`datos-desarrollo/catalogo/ejemplo.json`: productos con fotos, tarifas y zonas sin cobertura) con los casos de uso de la API; se niega si ya hay productos o en producción |
| `npm run lint` | ESLint (flat config) sobre todo el servicio |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run fronteras` | `dependency-cruiser` sobre `src/` y `scripts/` con las reglas de fronteras |
| `npm test` | Vitest, proyecto `unit` (sin infraestructura) |
| `npm run test:integracion` | Vitest, proyecto `integracion` (Postgres + Redis reales vía Testcontainers) |
| `npm run test:e2e` | Vitest, proyecto `e2e` (arranque completo con Supertest) |
| `npm run test:cobertura` | Vitest con cobertura sobre `unit` + `integracion`; umbral de líneas 80 % (`coverage_threshold`, D15 de la Fase 00b) |
| `npm run verify` | Puerta local de build: `prisma:generar` → `lint` → `typecheck` → `fronteras` → deriva del contrato → tests unitarios e integración (seis comprobaciones), en menos de 3 minutos con Postgres/Redis ya arriba |
| `npm run contrato:generar` | Genera `openapi/openapi.json` (público) y `openapi/openapi.interno.json` (completo) desde el código (D1/D2 de la Fase 00b) |
| `npm run contrato:deriva` | Regenera el contrato en memoria y lo compara byte a byte con lo commiteado; falla si difiere |
| `npm run contrato:lint` | Lint del contrato con Spectral (`.spectral.yaml`) sobre ambos documentos |
| `npm run contrato:diff` | Compara el documento público contra `main` con oasdiff; sin base commiteada, deja constancia sin fallar (D11); un retiro decidido se anota en `openapi/oasdiff-ignorar.txt` (una línea `MÉTODO /ruta texto-de-oasdiff` por cambio) en el mismo commit |
| `npm run secretos` | `gitleaks` sobre el árbol de trabajo (rápido; parte del hook `pre-push`) |
| `npm run secretos:historial` | `gitleaks` sobre el historial completo de commits (lento; solo en `ci`) |
| `npm run commits` | `commitlint` sobre el rango `merge-base(main, HEAD)..HEAD` (u override con `LUXE_COMMITS_DESDE`) |
| `npm run auditoria` | `npm audit` filtrado por el umbral `high` y las excepciones versionadas de `auditoria-excepciones.json`; `-- --directorio <carpeta>` audita otra aplicación con sus propias excepciones |
| `npm run flujos` | Valida estáticamente `.github/workflows/` con `actionlint` |
| `npm run changelog` | Regenera `CHANGELOG.md` con `git-cliff` desde los commits de Conventional Commits (`cliff.toml`); nunca se edita a mano |
| `npm run evals` | Vitest, proyecto `evals`: casos JSON contra el agente completo (Postgres + Redis reales) con un LLM guionado, sin red ni costo; umbral 100 % (Fase 07c). `EVALS_MODO=real` (con la clave del proveedor de los modelos configurados, `OPENAI_API_KEY` o `ANTHROPIC_API_KEY`; nunca en CI) lo corre contra el LLM real, 3 repeticiones, e imprime el costo; `EVALS_ESTILO=<ruta>` publica ese estilo candidato en la base de la corrida para medirlo antes de publicarlo con `prompt:estilo` |
| `npm run evals:anonimizar` | Convierte una conversación cruda de Chatwoot (`.evals-crudo/`, ignorado por git) en un caso del set dorado con marcadores estables; no escribe nada si sobrevive un dato personal (R14) |
| `npm run prompt:estilo` | Edita el estilo del bot sin desplegar (Fase 08c): `-- ver`, `-- historial`, `-- secciones` (solo lectura, sin textos), `-- publicar --archivo <ruta>` y `-- restaurar --version <n>`; valida el texto, guarda las últimas 10 versiones y no escribe el texto en logs. Tras publicar, correr los evals reales (EVL3) |
| `npm run usuario:crear` | Crea un usuario del back office (Fase 11a): `-- --email <correo> --nombre <nombre> --rol admin\|asesor`; pide la contraseña dos veces sin mostrarla (mínimo 12 caracteres), exige una terminal interactiva, guarda solo el hash argon2id y no pisa un correo existente |
| `npm run casos:sembrar` | Crea las categorías «Sistema» y «Políticas», los cinco casos del sistema, el caso de uso «Tratamiento de datos» (con el texto que ya haya en `parametro` o el de respaldo) y un caso de intención por cada `politica_<tema>`, retirando de `parametro` lo que copió (Fase 12); `-- --archivo <ruta.json>` suma los casos de un archivo de desarrollo; idempotente, nunca pisa un caso existente e informa solo cuántos insertó y cuántos ya existían |
| `npm run ci:hook` | Subconjunto rápido que corre el hook `pre-push`: lint, typecheck, tests unitarios, deriva del contrato, secretos y commitlint |
| `npm run ci` | Secuencia completa del servicio: `ci:hook` + fronteras + tests con cobertura + e2e + evals guionadas + lint/diff del contrato + auditoría + validación de workflows |

**Cliente** (dentro de `cliente/`, o desde la raíz con `npm --prefix cliente run <comando>`; detalle en
`docs/operacion/cliente-back-office.md`):

| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo con el proxy de `/api` a la API local |
| `npm test` | Tests de componentes (Vitest con jsdom) |
| `npm run test:herramientas` | Pruebas de las fronteras del lint, el proxy y la generación del cliente HTTP (Vitest en Node) |
| `npm run api:generar` | Regenera `src/app/api/` desde `openapi/openapi.json` con `ng-openapi-gen`; lo generado no se edita a mano (Fase 11b) |
| `npm run api:deriva` | Genera en una carpeta temporal y compara byte a byte con `src/app/api/`; falla si difiere y nombra los archivos |
| `npm run ci` | lint, tests, pruebas de herramientas, build y `api:deriva` |


## Reglas críticas

Las reglas de negocio R1-R16 de `SPEC.md` §4 son no negociables. Las más fáciles de romper sin
querer al escribir código:

1. El LLM **nunca** recibe precios para calcular ni accede a datos fuera de sus herramientas (R1, R2).
2. **Toda** salida al cliente pasa por el puerto de salida de `conversaciones` (R5).
3. **Nada** devuelve una conversación a `bot` salvo temporizador, admin o la bandeja (R6).
4. **Nunca** loguear contenido de mensajes, números completos, cédula ni correo (R14).
5. Textos al cliente y parámetros del negocio son **datos**, no constantes (R15).
6. El tiempo se lee del `Clock` inyectado, nunca de `Date.now()` / `new Date()` en lógica.
