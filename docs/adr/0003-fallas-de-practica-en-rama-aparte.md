# ADR-0003: Las fallas de práctica viven en una rama aparte

- Estado: aceptada
- Fecha: 2026-12-11

## Contexto
La plataforma nació con fallas sembradas a propósito (validaciones ausentes, lectura de archivos fuera
de la carpeta pública, errores que devolvían la pila completa). En un sistema real esas fallas son
inaceptables y no deben mezclarse con el código que sí tiene que funcionar.

## Decisión
`main` contiene la versión de calidad. La rama `practica` conserva la versión anterior con las fallas
intencionales para los ejercicios de depuración.

## Consecuencias
- Pendiente: un mecanismo para que el instructor inyecte incidencias de software a mitad de un proyecto
  sobre `main` (por ejemplo, parches aplicables). Mientras tanto se usa la rama `practica`.
- Las incidencias corregidas se documentan en `docs/incidencias/` con su estado.
