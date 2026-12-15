# ADR-0002: Arquitectura en capas con repositorios intercambiables

- Estado: aceptada
- Fecha: 2026-12-11

## Contexto
Las reglas de negocio, la validación, el acceso a datos y el HTTP estaban mezclados. Eso hacía difícil
probar una regla sin levantar todo y cambiar una parte sin tocar las demás.

## Decisión
Cuatro capas con dependencias en un solo sentido: `http` → `servicios` → `repos` → base de datos.

- **http:** rutas, cabeceras de seguridad (Helmet), límite de peticiones y traducción de errores a códigos HTTP.
- **servicios:** reglas de negocio y validación (Zod). No conocen Express ni SQL.
- **repos:** acceso a PostgreSQL, con una interfaz única que también implementa un repositorio en memoria para las pruebas.
- **dominio:** catálogos y transiciones de estado en un solo lugar.

Un **contrato de pruebas compartido** (`test/contrato/contratoRepos.js`) se ejecuta contra la implementación en
memoria y contra PostgreSQL, de modo que ambas no puedan desviarse.

## Consecuencias
- Las reglas de negocio se prueban en milisegundos y sin base de datos.
- Agregar un módulo exige tocar las cuatro capas; es más código, pero cada cambio queda acotado.
- Los errores esperados son `ErrorApp` con código estable; cualquier otro error responde 500 genérico
  con un identificador y sin detalles internos (la pila se registra solo en el servidor).
