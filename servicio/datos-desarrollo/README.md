# Datos de desarrollo

> **Datos de prueba.** Productos, precios, tarifas, cobertura y políticas son inventados para
> probar el bot. No son un catálogo real ni una oferta. No cargar contra una base de producción.

## Qué hay

| Archivo | Contenido |
|---|---|
| `catalogo/ejemplo.json` | Los 17 productos (con enlaces y ángulos de sus fotos), las 17 tarifas y las 7 zonas sin cobertura, con las tarifas y zonas por **código DANE** y un campo `lugar` solo para que una persona lo revise |
| `catalogo/ATRIBUCIONES.md` | Autor y licencia de cada foto |
| `asistente/casos.json` | 20 casos de intención de ejemplo en 6 categorías nuevas más Políticas, para grifería, accesorios de baño y lavaplatos (los 3 de política de siempre, el derecho de retracto y 16 en modo guía), para `npm run casos:sembrar -- --archivo datos-desarrollo/asistente/casos.json` (el mismo comando publica el estilo inicial del bot como versión 1 solo si `version_estilo` está vacía; no toca uno ya publicado) |

Los productos son 17 en 5 categorías (16 activos con 1-2 fotos, 1 inactivo sin fotos). Las tarifas cubren Bogotá,
Medellín, Cali, Atlántico, Santander, Cartagena (sin contra entrega) y una nacional. Sin cobertura: Amazonas, San Andrés,
Vaupés, Guainía, Vichada, Chocó y Turbo (Antioquia). El prefijo del SKU indica la categoría (`GL`, `GC`, `RD`, `SN`, `AS`).

## Cargar el catálogo de ejemplo

Con Postgres, Redis y MinIO arriba (`docker compose up -d`), la geografía sembrada (`npm run semilla:geografia`) y la base
sin productos:

```bash
npm run catalogo:ejemplo
```

- Crea cada producto con `CrearProducto`, le sube las fotos con `SubirFoto`, lo activa con `EditarProducto` si el archivo
  lo marca activo, y agrega las tarifas y las zonas con `AdministrarTarifas` y `AdministrarCobertura`: pasa por las mismas
  validaciones que la interfaz.
- **Se niega sin escribir nada** si ya hay algún producto o si `NODE_ENV` es `production`.
- Una foto que no se descarga (plazo de 15 s, tope de 10 MB) deja su producto inactivo con un aviso y sigue con el resto.
- Otro archivo: `npm run catalogo:ejemplo -- --archivo <ruta.json>`.
- No carga categorías ni stock: llegan con la 13c.

## Las fotos

Las fotos no están en el repositorio. Cada `url` de `fotos` en `ejemplo.json` apunta a un archivo libre de
Wikimedia Commons; el comando lo descarga con `fetch`, lo redimensiona y lo sube a MinIO. Hace falta internet al
cargar. Autor y licencia de cada una: `catalogo/ATRIBUCIONES.md`.

Para usar tus propias fotos, cambia las `url` por enlaces `http(s)`. El campo opcional `angulo` de cada foto dice qué
muestra: `frente`, `lateral_izquierdo`, `lateral_derecho`, `detalle` o `uso` (sin él, la foto queda sin etiquetar).
