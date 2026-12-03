# Medios Specification

## Purpose

Este es un dominio de capacidad nuevo (no existe `openspec/specs/medios/spec.md` previo). Define el
contrato observable del puerto `Almacenamiento` (**ADR-0012**: MinIO self-hosted, API S3-compatible,
guardar/obtenerUrl/eliminar siempre sobre una **clave de objeto**, nunca una ruta de filesystem — corrige
A14 del prototipo, que guardaba las fotos en disco local), de la lectura de un objeto por su clave y del
redimensionado de las fotos subidas desde el back office. Se separa de `catalogo` porque es una capacidad más genérica — cualquier módulo
futuro con archivos la reutiliza — mismo criterio que separó `horario` de `catalogo` en la Fase 02.

Desde la Fase 13b las fotos solo se suben desde el back office (CAT19): el importador, la descarga desde Google
Drive y el collage se retiraron (P79), y con ellos MED2-MED5 y MED7-MED9.

Fuera de esta spec (ver proposal, Out of Scope): el backend de almacenamiento en producción (Dokploy,
Fase 09 — ADR-0012 decide el backend, no su despliegue), la generación de imágenes placeholder sintéticas
(Q4, pospuesta), y la compensación/outbox si la base de datos falla después de que las fotos ya se
subieron a MinIO (riesgo heredado y aceptado del prototipo, ver Risks de proposal.md).

## Nota de implementación

El título exacto de cada escenario **es** el criterio de aceptación, no un detalle de estilo. Cada test
de esta fase MUST nombrarse `"<id del requisito> — <título del escenario>"`, usando el título exacto de
los encabezados `#### Scenario:` de abajo, sin parafrasear.

## Requirements

### Requirement: MED1 — El puerto Almacenamiento opera sobre claves de objeto, nunca sobre rutas de filesystem

El sistema MUST exponer un puerto `Almacenamiento` con las operaciones `guardar` (sube un archivo bajo
una clave de objeto), `obtenerUrl` (devuelve la URL para acceder a una clave ya guardada) y `eliminar`
(borra el objeto de una clave). Ninguna de las tres operaciones MUST aceptar ni devolver una ruta de
filesystem: `foto.clave_archivo` MUST ser una clave de objeto (ADR-0012), válida sin importar en qué máquina
corrió el servicio.

#### Scenario: Guardar un archivo lo asocia a una clave de objeto, no a una ruta de disco

- Dado un archivo de imagen y una clave de objeto,
- Cuando se guarda ese archivo con el puerto `Almacenamiento`,
- Entonces la operación queda asociada a esa clave de objeto, y ningún resultado expone una ruta de
  filesystem de la máquina donde corrió la importación.

#### Scenario: Obtener la URL de una clave guardada devuelve una URL utilizable

- Dado un archivo ya guardado bajo una clave de objeto,
- Cuando se pide su URL con el puerto `Almacenamiento`,
- Entonces el resultado es una URL desde la que se puede obtener ese archivo.

#### Scenario: Eliminar una clave borra el objeto correspondiente

- Dado un archivo guardado bajo una clave de objeto,
- Cuando se elimina esa clave con el puerto `Almacenamiento`,
- Entonces una consulta posterior de su URL ya no encuentra ese objeto.

### Requirement: MED6 — Redimensionamiento de las fotos originales a un límite de tamaño y formato

El sistema MUST redimensionar cada foto subida desde el back office para que su lado más largo no supere 1600 píxeles
(sin agrandar una foto más pequeña), respetando su orientación original, y MUST guardarla como JPEG con calidad 80, antes
de subirla al almacenamiento.

(Previously: también se aplicaba a cada foto descargada por el importador, retirado en esta fase.)

Fase que lo implementa: 03; ajustado por 13a y 13b

#### Scenario: Una foto más grande que el límite se reduce a 1600 píxeles de lado más largo

- Dada una foto original de 3000×2000 píxeles,
- Cuando se sube esa foto a un producto,
- Entonces la foto guardada en el almacenamiento tiene 1600 píxeles en su lado más largo, en formato JPEG, sin haberse
  agrandado.

#### Scenario: Una foto más pequeña que el límite no se agranda

- Dada una foto original de 800×600 píxeles,
- Cuando se sube esa foto a un producto,
- Entonces la foto guardada en el almacenamiento conserva sus 800×600 píxeles, sin agrandarse.

### Requirement: MED10 — Leer un objeto guardado por su clave

El puerto `Almacenamiento` MUST ofrecer la lectura de un objeto por su clave, devolviendo su
contenido y su tipo de contenido, para que quien necesite subir el archivo a otro sistema (el canal
de salida) no dependa de una URL pública ni de un disco local (MED1, ADR-0012). Leer una clave que no
existe MUST fallar con un error tipado propio del módulo, sin exponer detalles del proveedor.

Fase que lo implementa: 07b

#### Scenario: Un objeto guardado se lee con su contenido y tipo

- Dado un objeto guardado bajo una clave con tipo `image/jpeg`,
- Cuando se lee esa clave,
- Entonces se obtienen los mismos bytes y el tipo `image/jpeg`.

#### Scenario: Leer una clave inexistente falla con un error tipado

- Dado una clave que no corresponde a ningún objeto,
- Cuando se lee,
- Entonces la lectura falla con el error tipado de objeto no encontrado.
