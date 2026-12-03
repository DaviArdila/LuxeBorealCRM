# Datos de desarrollo

> **Datos de prueba.** Productos, precios, tarifas, cobertura y políticas son inventados para
> probar el bot. No son un catálogo real ni una oferta. No cargar contra una base de producción.

## Qué hay

`catalogo/` trae el catálogo de ejemplo en dos formatos mientras dura la Fase 13b:

- **`ejemplo.json`** es el formato vigente: lo carga `npm run catalogo:ejemplo`, que usa los mismos casos de uso que el
  back office.
- **Los `.csv` y `complemento.sql`** son el formato del importador, que se **retira** en la tarea T6 de la 13b (junto con
  `npm run catalogo:importar`); entonces se borran y este archivo queda solo con `ejemplo.json`.

| Archivo | Contenido |
|---|---|
| `ejemplo.json` | Los 17 productos (con enlaces y ángulos de sus fotos), las 17 tarifas y las 7 zonas sin cobertura de los CSV, con las tarifas y zonas por **código DANE** y un campo `lugar` solo para que una persona lo revise |
| `productos.csv` | 17 productos en 5 categorías (16 activos con 1-2 fotos, 1 inactivo sin fotos) |
| `tarifas.csv` | Bogotá, Medellín, Cali, Atlántico, Santander, Cartagena (sin contra entrega) y tarifa nacional |
| `cobertura.csv` | Sin cobertura: Amazonas, San Andrés, Vaupés, Guainía, Vichada, Chocó y Turbo (Antioquia) |
| `parametros.csv` | Horario, recargo y factor volumétrico (los textos ya no van aquí: el importador los rechaza) |
| `../asistente/casos.json` | 20 casos de intención de ejemplo en 6 categorías nuevas más Políticas, para grifería, accesorios de baño y lavaplatos (los 3 de política de siempre, el derecho de retracto y 16 en modo guía), para `npm run casos:sembrar -- --archivo datos-desarrollo/asistente/casos.json` (el mismo comando publica el estilo inicial del bot como versión 1 solo si `version_estilo` está vacía; no toca uno ya publicado) |
| `excepciones_horario.csv` | Festivos de oct-dic 2026 |
| `complemento.sql` | Categorías y stock (el importador no los carga; ver abajo) |
| `ATRIBUCIONES.md` | Autor y licencia de cada foto |

Categorías: Grifería de lavamanos, Grifería de cocina, Regaderas y duchas, Sanitarios, Accesorios y
sifones. El prefijo del SKU indica la categoría (`GL`, `GC`, `RD`, `SN`, `AS`).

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
- No carga categorías ni stock (la 13c); `complemento.sql` sigue siendo la forma de dárselos mientras tanto.

### Carga con el importador (se retira en la T6)

Con el importador, que hace upsert por SKU y desactiva los productos que no estén en `productos.csv`:

```bash
npm run catalogo:importar -- --dir datos-desarrollo/catalogo
docker exec -i luxeborealcrm-postgres-1 psql -U luxe -d luxeboreal < datos-desarrollo/catalogo/complemento.sql
```

- Re-ejecutar ambos comandos no duplica nada (el importador hace upsert por SKU; el SQL es idempotente).
- Importar desactiva los productos que no estén en `productos.csv` (comportamiento normal, IMP11).
- Para validar sin escribir: añade `--solo-validar`.

## Las fotos

Las fotos no están en el repositorio. Cada `url` de `fotos` en `ejemplo.json` apunta a un archivo libre de
Wikimedia Commons; el comando lo descarga con `fetch`, lo redimensiona y lo sube a MinIO. Hace falta internet al
cargar. Autor y licencia de cada una: `catalogo/ATRIBUCIONES.md`.

Para usar tus propias fotos, cambia las `url` por enlaces `http(s)`. El campo opcional `angulo` de cada foto dice qué
muestra: `frente`, `lateral_izquierdo`, `lateral_derecho`, `detalle` o `uso` (sin él, la foto queda sin etiquetar). En
los CSV del importador son las columnas `fotos` y `fotos_angulos`, separadas por `;`.

## Por qué `complemento.sql`

El importador no lee categoría ni stock (la tabla `categoria_producto` existe, pero el formato de
importación no la alimenta). El SQL los asigna sin tocar el esquema; el stock entra con su movimiento de
ledger `semilla de desarrollo`. Las categorías usan `gen_random_uuid()` (v4), no UUID v7: basta para
pruebas.
