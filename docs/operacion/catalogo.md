# Productos, fotos, tarifas y cobertura del catálogo

**Resumen.** Los productos se crean, editan, activan y fotografían en el back office, en **Inventario → Productos**
(Fase 13a). Las tarifas de envío y las zonas sin cobertura se cargan en **Bot → Tarifas** y **Bot → Cobertura** (Fase
13b). El admin escribe; el asesor solo mira productos y no ve tarifas ni cobertura. Lo que guardas lo ve el bot en su
**siguiente mensaje**, sin reiniciar ni desplegar. Google Sheets y `catalogo:importar` ya no existen.

## Quién puede qué

| Rol | Ve la lista y las fotos | Crea, edita, activa y sube fotos |
|---|---|---|
| `admin` | Sí | Sí |
| `asesor` | Sí | No: no ve los botones, y si llama a la API recibe `403` |

## Crear y editar un producto

«Nuevo producto» abre una ventana. Todo producto nace **inactivo**: el bot no lo ofrece hasta que lo actives.

| Campo | Regla |
|---|---|
| SKU | `SKU-` seguido de letras, números o guiones; se guarda en mayúsculas. **No se edita** después de crear y no puede repetirse |
| Nombre | De 1 a 24 caracteres |
| Descripción corta | De 1 a 72 caracteres; es lo que el bot ve en su lista de productos |
| Descripción larga | No puede quedar vacía; es la ficha que lee el bot |
| Precio | Pesos colombianos enteros, mayor que 0 (sin puntos ni decimales). El bot nunca calcula precios: usa este valor ya formateado |
| Peso y medidas | Opcionales; enteros de 0 en adelante (gramos y milímetros). Se usan para cotizar el envío |

Si un campo no cumple, la ventana muestra el motivo bajo ese campo y **conserva lo que escribiste**.

Un producto **no se borra**: si ya no se vende, se desactiva y deja de aparecer en el bot.

### Dos personas a la vez

Cada producto lleva la fecha de su última modificación. Si otra persona lo cambió mientras lo editabas, el guardado se
rechaza y la pantalla ofrece «Recargar producto»: así nadie pisa en silencio el trabajo del otro.

## Activar y desactivar

- **Activar** exige al menos una foto. Sin fotos, la pantalla dice qué falta.
- **Desactivar** siempre se puede.
- No puedes borrar la última foto de un producto activo: desactívalo primero.

## Fotos

La ventana de un producto existente trae su galería.

| Qué | Cómo funciona |
|---|---|
| Formatos y tamaño | JPEG, PNG o WebP de hasta 10 MB, comprobado por el contenido y no por la extensión |
| Cantidad | Hasta 6 por producto |
| Subir | Arrastrando o eligiendo varias a la vez; se envían una por una y el error de un archivo no frena a los demás |
| Tamaño guardado | Cada foto se reduce a 1600 píxeles de lado más largo (sin agrandar las pequeñas) y se guarda como JPEG |
| Portada | La primera foto es la portada; puedes marcar otra y siempre queda una sola |
| Orden | Con «Mover antes» y «Mover después»; el bot las envía en ese orden |
| Ángulo | Frente, lateral izquierdo, lateral derecho, detalle o uso; sirve para que el bot sepa qué foto mostrar si el cliente la pide |
| Borrar | Pide confirmación; si borras la portada, la siguiente pasa a serlo |

El progreso de cada archivo se muestra como «Subiendo…», «Lista» o su error; no hay porcentaje.

## Cuándo lo ve el bot

Cada escritura (crear, editar, activar, subir, ordenar o borrar una foto) descarta la copia del catálogo que el bot
guarda en Redis, así que el siguiente mensaje de un cliente ya trae el cambio. Si Redis falla en ese momento, el cambio
queda guardado igual, el servidor deja un aviso en los logs y la copia vieja caduca sola en 5 minutos.

## Si algo no sale como esperabas

| Ves | Qué pasó | Qué hacer |
|---|---|---|
| `409 sku-duplicado` | El SKU está en uso | Usa otro; el SKU no se reutiliza |
| `409 producto-modificado`, o el aviso de edición ajena | Otra persona lo editó antes | «Recargar producto» y vuelve a aplicar tu cambio |
| `409 producto-sin-fotos` | Intentaste activar sin fotos, o borrar la última de un producto activo | Sube una foto, o desactiva primero |
| `409 limite-fotos` | Ya tiene 6 fotos | Borra una antes de subir otra |
| `422 foto-invalida` | No es JPEG, PNG ni WebP, o el ángulo no existe | Convierte el archivo |
| `413 archivo-muy-grande` | Pesa más de 10 MB | Reduce el archivo |
| El producto activo no sale en el bot | Pasó menos de un instante, o Redis falló al invalidar | Espera hasta 5 minutos y revisa los logs del servicio |

## Tarifas de envío

**Bot → Tarifas** (solo `admin`). Una tarifa dice cuánto cuesta y cuánto tarda el envío a un destino para una franja de
peso.

| Campo | Regla |
|---|---|
| Alcance | **Nacional** (sin lugar), **Departamento** o **Ciudad** (de ese departamento). Los lugares se eligen de una lista por código DANE |
| Peso mínimo y máximo | Gramos enteros; el máximo vacío es «sin tope» |
| Rango de precio | Pesos enteros mayores que 0; el mínimo no puede superar al máximo |
| Días | Enteros desde 0; el mínimo no puede superar al máximo |
| Contra entrega | Si ese destino la admite |

### Cómo elige el bot la tarifa

Primero mira si el destino está **excluido** en Cobertura: si lo está, no cotiza, aunque tenga tarifa. Si no, busca la
tarifa más específica que cubra el peso del pedido:

1. la de la **ciudad**;
2. si no hay, la de su **departamento**;
3. si no hay, la **nacional**.

Dentro de un mismo destino, las franjas de peso **no pueden solaparse** (los extremos cuentan: 0-5000 y 5000-8000 chocan;
0-5000 y 5001-8000 conviven). Para cambiar una franja sin chocar contigo misma, edita la tarifa en lugar de crear otra.

### Sin tarifa nacional

Un destino sin tarifa propia ni de su departamento solo puede caer a la nacional. Si no existe ninguna, el bot lo trata
como **sin cobertura**. La pantalla lo avisa arriba de la lista: carga siempre una tarifa nacional.

### Borrar una tarifa

La confirmación dice a qué tarifa caerá ese destino (por ejemplo, Medellín pasa a usar la de Antioquia). Ese texto es una
ayuda calculada con la lista cargada; el bot decide con la regla del servidor.

## Cobertura

**Bot → Cobertura** (solo `admin`) lista las zonas a las que **no** se envía: un departamento entero o una ciudad. El
motivo es opcional (hasta 120 caracteres), es solo para el equipo y el bot no lo dice. Una zona repetida se rechaza con
`409 zona-duplicada`; quitarla devuelve la cobertura y el destino vuelve a cotizarse con su tarifa.

## Catálogo de ejemplo para desarrollo

En una base de desarrollo vacía, `npm run catalogo:ejemplo` (dentro de `servicio/`) carga los productos, fotos, tarifas y
zonas de `servicio/datos-desarrollo/catalogo/ejemplo.json` con los mismos casos de uso que la interfaz. Se niega si ya hay
productos o si corre en producción. Detalle en [datos de desarrollo](../../servicio/datos-desarrollo/README.md).

## Si algo de tarifas o cobertura falla

| Ves | Qué pasó | Qué hacer |
|---|---|---|
| `422 tarifa-invalida` | Un rango invertido, una ciudad de otro departamento o una franja que se solapa | La ventana muestra el motivo junto al campo; corrígelo |
| `404 tarifa-no-encontrada` | Otra persona la borró | Recarga la lista |
| `409 zona-duplicada` | Esa zona ya está excluida | No hace falta agregarla |
| `422 zona-invalida` | La ciudad no es del departamento elegido | Elige de nuevo el par |
| El bot dice «sin cobertura» en todas partes | No hay tarifa nacional | Crea una (el aviso de la pantalla lo señala) |

## Qué sigue

El stock llega en la 13c. Este mismo camino (API de admin) es el que usa la pantalla; el contrato está en `openapi/openapi.json`
y la guía del cliente en [cliente del back office](cliente-back-office.md).
