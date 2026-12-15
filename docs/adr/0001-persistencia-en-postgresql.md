# ADR-0001: Persistencia en PostgreSQL con migraciones versionadas

- Estado: aceptada
- Fecha: 2026-12-11

## Contexto
El prototipo guardaba todo en memoria: al reiniciar el servidor se perdían los datos, no había
garantías de integridad y cada módulo validaba a su manera.

## Opciones consideradas
1. **Seguir en memoria:** simple, pero sin persistencia ni integridad. No sirve para una organización real.
2. **SQLite:** sin servidor, pero con poca concurrencia y distinto del motor que se usaría en producción.
3. **PostgreSQL:** transacciones, bloqueos de fila, restricciones, tipos de fecha y numéricos exactos.

## Decisión
PostgreSQL 16. El esquema vive en `backend/migraciones/*.sql` y se aplica en orden con un registro en
`schema_migrations` y un cerrojo para que dos instancias no migren a la vez. Las restricciones `CHECK` y
las llaves foráneas repiten las reglas del dominio: la base rechaza datos inválidos aunque no lleguen por la API.

## Consecuencias
- Hace falta una base de datos para correr el sistema (se resuelve con `docker compose`).
- Los cambios de esquema son nuevas migraciones; nunca se edita una migración ya aplicada.
- Las operaciones que leen y luego escriben usan transacciones con `SELECT ... FOR UPDATE`
  (cambios de estado y registro de avances) para evitar que dos peticiones simultáneas se pisen.
