# Proposal: Fase 13b — Tarifas, cobertura y retiro de Google Sheets

- Change: `fase-13b-envios-y-retiro-de-sheets` · Fase de la hoja de ruta: **13b** · Rama:
  `fase-13b-envios-y-retiro-de-sheets`
- Fecha: 2026-12-03 · Estado: **aprobada** (2026-12-03, el dueño)
- Depende de: **13a cerrada** (productos y fotos ya se administran en la interfaz).
- Absorbe la antigua **Fase 15 (Tarifas y cobertura)** (P83).
- ADR: [0015](../../../docs/adr/0015-importacion-por-archivo-con-exportacion-previa.md) (la base es la fuente de verdad).
- Decisiones del dueño que usa: P79 (retiro de Sheets y del comando), P83 (todo el contexto del bot desde la interfaz).

## Intent

Después de la 13a, lo único del contexto del bot que todavía solo entra por Google Sheets son las **tarifas de envío**
(`tarifa_estimada`) y las **zonas sin cobertura** (`zona_sin_cobertura`). Con ellas el bot cotiza: primero mira si el
destino está excluido (CAT7) y luego elige la tarifa más específica (CAT8).

| Pestaña de Sheets | Dónde se administra después de esta fase |
|---|---|
| `productos` (y fotos) | «Inventario → Productos» (13a) |
| `tarifas` | «Bot → Tarifas» (esta fase) |
| `cobertura` | «Bot → Cobertura» (esta fase) |
| `parametros` | «Bot → Horario» y «Bot → Envíos» (Fase 12) |
| `excepciones_horario` | «Bot → Horario» (Fase 12) |

Con eso ya nada depende del importador, y esta fase lo **retira**: Google Sheets, el comando `catalogo:importar`, la
descarga desde Drive y el collage.

Éxito: el dueño agrega una tarifa para Pereira, pregunta por WhatsApp cuánto cuesta el envío a Pereira y el bot responde
con el rango nuevo; marca Leticia como sin cobertura y el bot dice que no llega allí. `npm run catalogo:importar` ya no
existe y el repositorio no tiene código de Sheets.

## Decisiones ya tomadas (no se reabren)

| Tema | Decisión | Dónde |
|---|---|---|
| Fuente de verdad | La base de datos; todo se edita en la interfaz | ADR-0015, P79 |
| Google Sheets y `catalogo:importar` | Se retiran, al final de esta fase | P79, P83 |
| Reglas de una tarifa | Las del importador (IMP6) y la elección de CAT8, sin cambios | P83 |
| Permisos | Solo el admin ve y edita tarifas y cobertura, como el resto del grupo «Bot» | P80, SHL15 |

## Scope

### In Scope

1. Tarifas: listar, crear, editar y borrar, con las reglas de IMP6 (rangos no invertidos y franjas de peso que no se
   solapan en un mismo destino).
2. Zonas sin cobertura: listar, agregar (departamento entero o una ciudad) y quitar.
3. Lectura de departamentos y ciudades DANE para los selectores del cliente.
4. Cliente: pantallas «Tarifas» y «Cobertura» dentro del grupo «Bot».
5. Retiro del importador, de Sheets, de la descarga desde Drive, del collage, del comando y de sus variables y specs.
6. Datos de desarrollo: un comando solo para desarrollo que carga el catálogo de ejemplo usando los mismos casos de uso
   de la interfaz (Q2).

### Out of Scope

| Qué | Dónde | Motivo |
|---|---|---|
| Stock y movimientos | Fase 13c | P83 |
| Reporte de `evento_fuera_cobertura` (destinos pedidos sin cobertura) | Posterior, si el dueño lo pide | El bot ya los registra (CAT9); nadie los lee todavía |
| Carga masiva de tarifas por archivo | Cuando el dueño la pida | Son pocas filas (hoy 17) |
| Cambiar cómo se elige la tarifa (CAT8) | — | No se pidió |

## Qué se migra del prototipo

| Pieza del prototipo | Decisión | Motivo |
|---|---|---|
| Importador desde Google Sheets (`importar-catalogo`) | **descartar** | ADR-0015: la hoja viva pisa lo editado; P79 |
| Descarga de fotos desde Drive | **descartar** | Las fotos se suben en la pantalla (13a) |
| Collage de fotos | **descartar** | Apagado por defecto desde la 08b; el bot envía fotos sueltas con ángulo |
| Validación de tarifas (rangos y solapes) | **conservar** | Pasa a una función de dominio que usa la API |
| Resolución de nombres a DANE | **descartar** | La interfaz elige por código con selectores; no hay texto que adivinar (IMP9) |

Tests del prototipo que esta fase reemplaza: ninguno nuevo; los del importador de la Fase 03 se retiran con su código.

## Risks

| Riesgo | Impacto | Mitigación |
|---|---|---|
| El retiro borra mucho código y tests (~2.000 líneas) | PR de retiro grande | **size:exception** prevista para T6: casi todo es borrado y un retiro a medias no compila |
| Dos admins agregan a la vez franjas que se solapan en el mismo destino | Dos tarifas para el mismo peso; CAT8 elegiría una sin criterio | Cerrojo de Postgres por destino dentro de la transacción (D2) |
| Una base nueva queda sin tarifas | El bot dice «sin cobertura» en todas partes | La pantalla avisa cuando no hay tarifa nacional; la guía lo explica; en desarrollo, el comando de ejemplo (Q2) |
| Borrar una tarifa por error | Ese destino cae a la tarifa del departamento o la nacional | Confirmación antes de borrar; la pantalla muestra a qué cae ese destino |

## Rollback

Los slices de tarifas, cobertura y cliente no cambian el esquema y revertirlos no pierde datos. Revertir el slice de
retiro (T6) devuelve el importador tal como quedó tras la 13a. Si el dueño aprueba borrar `clave_collage` y `fotos_hash`
(Q1), esa migración va sola en su commit y su reversa es volver a crear las dos columnas vacías.

## Preguntas para el dueño

| # | Pregunta | Recomendación | Bloquea |
|---|---|---|---|
| Q1 | ¿Se borran las columnas `producto.clave_collage` y `producto.fotos_hash`, que quedan sin uso al retirar el collage y el importador? | **Sí, en esta fase**, con una migración propia en T6. Es esquema: solo con tu decisión | **Decidida: sí** (2026-12-03, el dueño aprobó las recomendaciones) |
| Q2 | ¿Cómo se cargan los datos de ejemplo en desarrollo sin el importador? | **Un comando solo para desarrollo**, `npm run catalogo:ejemplo`, que crea los 17 productos, sus fotos, las tarifas y la cobertura de ejemplo con los mismos casos de uso de la interfaz, y se niega si ya hay productos o si corre en producción | No (default aplicado) |
| Q3 | ¿Editar una tarifa reemplaza todos sus campos? | **Sí**: la ventana manda la tarifa completa y se valida entera; no hace falta control de edición simultánea porque son pocas filas y solo las toca el admin | No (default aplicado) |
