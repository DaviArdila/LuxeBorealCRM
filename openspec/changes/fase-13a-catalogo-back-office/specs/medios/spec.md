# Delta for medios

## Purpose

Las fotos también pueden subirse desde el back office (CAT19). El redimensionado (MED6) pasa a aplicarse a la subida y se
mueve a `medios` para que lo usen la subida y, hasta la 13b, el importador. La descarga desde enlaces y el collage se
retiran en la 13b junto con el importador.

## MODIFIED Requirements

### Requirement: MED6 — Redimensionamiento de las fotos originales a un límite de tamaño y formato

El sistema MUST redimensionar cada foto, **subida desde el back office** o descargada por el importador mientras exista,
para que su lado más largo no supere 1600 píxeles (sin agrandar una foto más pequeña), respetando su orientación
original, y MUST guardarla como JPEG con calidad 80, antes de subirla al almacenamiento.

(Previously: se aplicaba solo a cada foto descargada por el importador.)

Fase que lo implementa: 03; ajustado por 13a

#### Scenario: Una foto más grande que el límite se reduce a 1600 píxeles de lado más largo

- Dada una foto original de 3000×2000 píxeles,
- Cuando se sube esa foto a un producto,
- Entonces la foto guardada en el almacenamiento tiene 1600 píxeles en su lado más largo, en formato JPEG, sin haberse
  agrandado.

#### Scenario: Una foto más pequeña que el límite no se agranda

- Dada una foto original de 800×600 píxeles,
- Cuando se sube esa foto a un producto,
- Entonces la foto guardada en el almacenamiento conserva sus 800×600 píxeles, sin agrandarse.
