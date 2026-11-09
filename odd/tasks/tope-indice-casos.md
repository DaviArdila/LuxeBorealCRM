# Tope del índice de casos: de 60 a 300

- Objetivo: que el dueño pueda tener hasta 300 casos de intención activos sin que el bot deje de ver ninguno.
- Problema: el índice del prompt se recortaba a 60 casos y 6.000 caracteres (CAS8); el caso 61 quedaba invisible para el
  bot y solo lo decía un aviso en el log.
- Alcance autorizado (2026-11-09): subir el tope a 300 casos, y nada más. El tope de caracteres sube en la misma
  proporción (30.000, unos 100 por caso), porque con 6.000 el índice se seguiría cortando cerca del caso 60.
- Fuera de alcance: aviso en pantalla al acercarse al tope, límite del «cuándo aplica», casos fijados, catálogo de
  productos en el prompt y búsqueda por significado.
- Restricciones: sin cambio de esquema ni de contrato; el tope de 8.000 caracteres de textos en el prompt no cambia, así
  que con muchos casos el prompt lleva solo el índice y el texto se pide con `consultar_caso`.
- TDD: estricto, runner Vitest (`npm test`, `npm run test:integracion`).

## Tareas

- [x] T1 — `MAX_CASOS_INDICE` 300 y `MAX_CARACTERES_INDICE` 30.000, con sus tests (unitarios e integración), la spec
  CAS8 y la nota en el ADR-0024. Ruta: inline

## Pendiente de medir

- Que el modelo elija bien entre cientos de casos parecidos es una estimación, no una medición: falta una corrida de
  evals reales con un índice grande (EVL3) antes de cargar tantos casos en producción.
- Un índice lleno pesa unos 30.000 caracteres en cada turno (parte estable del prompt, la cachea el proveedor).
