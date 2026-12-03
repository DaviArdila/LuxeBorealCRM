# Proposal: Fase 13a — Productos y fotos en el back office

- Change: `fase-13a-catalogo-back-office` · Fase de la hoja de ruta: **13a** · Rama: `fase-13a-catalogo-back-office`
- Fecha: 2026-11-01, **reescrita el 2026-12-03** con el alcance recortado (P83) · Estado: **spec en revisión** (solo
  el dueño la pasa a `aprobada`)
- Depende de: **12d cerrada**. La sigue la **13b** (tarifas, cobertura y retiro de Google Sheets).
- ADR: [0015](../../../docs/adr/0015-importacion-por-archivo-con-exportacion-previa.md) (la base es la fuente de verdad).
  Se apoya en 0021 (sesión y roles), 0022 (cliente Angular) y 0023 (estructura).
- Decisiones del dueño que usa: P79 (retiro de Sheets), P80 (reglas del catálogo) y P83 (alcance recortado y menú de dos
  áreas).

## Intent

El bot vende lo que hay en las tablas `producto` y `foto`, y hoy esas tablas solo se llenan con `npm run
catalogo:importar` desde Google Sheets. El dueño no puede crear ni editar un producto desde el back office.

Esta fase hace lo **mínimo para alimentar al bot desde la interfaz**:

1. **Productos** se crean, editan, activan y desactivan desde una pantalla, con las mismas validaciones del importador y
   protección cuando dos personas editan a la vez.
2. **Fotos** se suben desde el navegador, se ordenan y se marcan como portada o con su ángulo.
3. **Menú de dos áreas**: «Inventario» (productos) y «Bot» (casos de uso, estilo, horario, envíos y gasto del LLM).

En el menú se llama «Inventario», pero esta fase **no** maneja stock: el bot no lo lee (P81). El stock y sus movimientos
llegan en la 13c.

Éxito: el dueño crea un producto, le sube tres fotos, marca la portada, lo activa, y en el siguiente mensaje de WhatsApp
el bot lo ofrece con su precio y su foto. Edita el precio y el siguiente mensaje ya trae el precio nuevo. Un asesor ve los
productos pero no puede editarlos.

## Decisiones ya tomadas (no se reabren)

| Tema | Decisión | Dónde |
|---|---|---|
| Fuente de verdad | La base de datos; el día a día se hace en la interfaz | ADR-0015, P79 |
| SKU | Inmutable tras crear el producto | P80 |
| Borrado | Un producto nunca se borra, se desactiva | P80 |
| Permisos | El asesor ve los productos; solo el admin los edita | P80 |
| Menú | Dos áreas: «Inventario» y «Bot»; Horario, Envíos y Gasto del LLM pasan al grupo «Bot» | P83 |
| Categorías | Fuera: el bot no las usa y hoy siempre quedan vacías | P83 |
| Carga masiva `.xlsx` | Pospuesta: los productos se cargan uno por uno | P83 |
| Tarifas, cobertura y retiro de Sheets | En la 13b, en ese orden: el retiro va al final | P83 |

## Scope

### In Scope

1. Casos de uso de escritura en `catalogo`: crear, editar, activar y desactivar productos, con una validación de dominio
   que también usa el importador mientras exista.
2. Fotos: subir (JPEG, PNG o WebP), redimensionar con las reglas de hoy (MED6), ordenar, marcar portada y ángulo, borrar;
   máximo 6 por producto.
3. API de admin bajo `/api/v1/catalogo/productos` con contrato OpenAPI; lectura para `admin` y `asesor`, escritura solo
   `admin`.
4. Cliente: área **Inventario** con la pantalla «Productos» (lista con buscador, ventana de edición y galería de fotos).
5. Menú reorganizado en «Inventario» y «Bot», sin mover las pantallas existentes de carpeta.
6. Cada escritura invalida la caché del catálogo (CAT5): el bot ve el cambio en el siguiente mensaje.
7. Guía de operación `docs/operacion/catalogo.md` y specs, contrato y documentación al día.

### Out of Scope

| Qué | Dónde | Motivo |
|---|---|---|
| Tarifas y zonas sin cobertura en la interfaz | Fase 13b | P83 |
| Retiro de Google Sheets, del comando y del collage | Fase 13b, al final | Sin tarifas en la interfaz, retirarlo deja las tarifas sin forma de cargarse |
| Stock, movimientos, alertas de stock bajo | Fase 13c | P83: el bot no lo lee |
| Categorías de producto | Cuando el dueño las pida | P83 |
| Carga masiva por plantilla `.xlsx` | Cuando el dueño la pida | P83 |
| Fotos desde enlaces (Drive) | Posterior, si se pide | Las fotos se suben en la pantalla |
| Disponibilidad en el bot | Fase 16 | P81 |
| Historial de cambios de un producto | Posterior | La edición simultánea se protege con `actualizado` |

## Qué se migra del prototipo

| Pieza del prototipo | Decisión | Motivo |
|---|---|---|
| Panel web con «Importar ahora» | **descartar** | Retirado en el prototipo (su ADR-0006); el back office es Angular (ADR-0022) |
| Validación de filas de producto | **conservar** | Pasa a una función de dominio que usan la API y, hasta la 13b, el importador |
| Redimensionado de fotos (sharp, 1600 px, JPEG 80) | **conservar** | MED6 sin cambios; pasa a `medios` para que lo use la subida |
| Importador desde Google Sheets | **posponer** su retiro | Fase 13b (P83) |

Tests del prototipo que esta fase reemplaza: ninguno.

## Risks

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Entre la 13a y la 13b conviven la pantalla y el importador | Correr `catalogo:importar` desactiva los productos creados en la pantalla que no estén en la hoja (IMP11) | La guía y el aviso de la pantalla dicen que, desde la 13a, **no se corre el importador**; la 13b lo retira |
| Subida de archivos | Archivos enormes o que no son imágenes | Límite de tamaño en el interceptor, tipo comprobado por contenido con `sharp`, solo admin |
| Dos admins editan el mismo producto | Uno pisa al otro | Bloqueo optimista con `actualizado` (`409 producto-modificado`) |
| Mover Horario, Envíos y Gasto del LLM de grupo | Un enlace guardado deja de funcionar | Las rutas no cambian (`/configuracion/...`); solo cambia el grupo del menú |

## Rollback

Cada slice es un PR propio sin cambios de esquema. Revertir los slices de la API o del cliente no pierde datos: los
productos y las fotos creados quedan en la base y en el almacenamiento, y el importador sigue disponible hasta la 13b.

## Preguntas para el dueño

| # | Pregunta | Recomendación | Bloquea |
|---|---|---|---|
| Q1 | ¿Tamaño máximo de una foto subida? | **10 MB**, JPEG, PNG o WebP; se guarda redimensionada (MED6) | No (default aplicado) |
| Q2 | ¿Se puede crear un producto sin fotos? | **Sí, pero queda inactivo** hasta que tenga al menos una (hoy el importador exige fotos a un producto activo, IMP4) | No (default aplicado) |
| Q3 | ¿El asesor ve el área «Inventario»? | **Sí, solo lectura** (P80) | No (default aplicado) |
