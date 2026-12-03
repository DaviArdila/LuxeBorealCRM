# Delta for geografia

## Purpose

Dominio nuevo en `openspec/specs/`. El catálogo DANE (`departamento`, `ciudad`) lo siembra `npm run semilla:geografia`
(PER13) y hasta ahora solo lo leía el importador. Las pantallas de tarifas y cobertura (CAT24, CAT25) necesitan elegir
departamento y ciudad por código, así que `geografia` expone una lectura de solo consulta.

## Nota de implementación

Cada test MUST nombrarse `"<id> — <título del escenario>"`. Las rutas son relativas a `/api/v1`.

## ADDED Requirements

### Requirement: GEO1 — Lectura de departamentos y ciudades para el back office

`GET /geografia/departamentos` MUST listar los departamentos con su código y su nombre, ordenados por nombre.
`GET /geografia/departamentos/{id}/ciudades` MUST listar las ciudades de ese departamento con su código y su nombre,
ordenadas por nombre; un departamento inexistente MUST responder `404 departamento-no-encontrado`. Las dos rutas MUST
admitir solo `admin` y MUST NOT escribir nada.

Fase que lo implementa: 13b

#### Scenario: GEO1 — Los departamentos salen ordenados por nombre

- Dado el catálogo DANE sembrado,
- Cuando un admin lista los departamentos,
- Entonces vienen los 33 con su código, el primero es Amazonas y el último Vichada.

#### Scenario: GEO1 — Las ciudades de un departamento

- Dado el catálogo DANE sembrado,
- Cuando un admin lista las ciudades de Antioquia (`05`),
- Entonces vienen solo ciudades de Antioquia, ordenadas por nombre, y Medellín está entre ellas.

#### Scenario: GEO1 — Un departamento inexistente responde 404

- Dado el código `98`, que no es de ningún departamento DANE,
- Cuando se listan sus ciudades,
- Entonces la respuesta es `404 departamento-no-encontrado`.
