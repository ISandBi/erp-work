# IS&BI

Plataforma interna de la consultoría de software IS&BI: personas, clientes, proyectos, avances,
entregables, documentos y tickets de TI dirigidos a QA, Testing, UI/UX y Desarrollo.

## Arquitectura

```
frontend/  React + Vite (JSX)           interfaz web
backend/   Node.js + Express            API REST
           ├─ src/http/                 rutas, seguridad, manejo de errores
           ├─ src/servicios/            reglas de negocio (no conocen HTTP ni SQL)
           ├─ src/repos/                acceso a PostgreSQL
           ├─ src/validacion/           esquemas de entrada (Zod)
           ├─ src/dominio/              catálogos y transiciones de estado
           └─ migraciones/              esquema SQL versionado
docs/      guía para alumnos, ADR, incidencias
```

Las decisiones de diseño están en `docs/adr/`.

## Cómo correrla

### Opción 1: todo con Docker (la más simple)

Requiere Docker Desktop.

```bash
docker compose up --build
```

Abre http://localhost:3000. La primera vez carga datos de ejemplo.

### Opción 2: desarrollo con recarga automática

```bash
docker compose up -d db                 # solo PostgreSQL
cp backend/.env.example backend/.env    # en PowerShell: Copy-Item backend\.env.example backend\.env

cd backend && npm install && npm run dev      # API en http://localhost:3000
cd frontend && npm install && npm run dev     # interfaz en http://localhost:5173
```

## Pruebas

```bash
cd backend
npm test                      # unitarias y de la API; no necesitan base de datos
npm run test:integracion      # contra PostgreSQL; requiere DATABASE_URL_PRUEBAS
```

La base de pruebas debe llamarse `*_test` o `*_pruebas`: las pruebas borran su esquema y se niegan
a correr contra cualquier otra. Ejemplo con la base del `docker-compose.yml`:

```bash
docker compose exec db createdb -U erp erp_test
DATABASE_URL_PRUEBAS=postgres://erp:erp@localhost:5432/erp_test npm run test:integracion
```

## Configuración

Variables de entorno (ver `backend/.env.example`):

| Variable | Descripción | Por defecto |
|---|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL (obligatoria) | — |
| `PORT` | Puerto de la API | `3000` |
| `MIGRAR_AL_ARRANCAR` | Aplica migraciones pendientes al iniciar | `true` |
| `SEMBRAR_DEMO` | Carga datos de ejemplo si la base está vacía | `false` |
| `LIMITE_PETICIONES` | Peticiones por minuto y por IP en `/api` | `300` |
| `CONFIAR_EN_PROXY` | `true` si está detrás de un proxy inverso | `false` |
| `FORZAR_HTTPS` | `true` si solo se publica por HTTPS (activa HSTS) | `false` |

## API

| Recurso | Rutas |
|---|---|
| Salud | `GET /api/salud`, `GET /api/salud/listo` |
| Resumen | `GET /api/resumen` |
| Organización | `GET/POST /api/personas`, `GET/POST /api/clientes`, `GET /api/areas` |
| Proyectos | `GET/POST /api/proyectos`, `GET /api/proyectos/:id`, `POST .../estado`, `.../avances`, `.../entregables`, `.../entregables/:id/estado`, `.../documentos` |
| Tickets | `GET/POST /api/tickets`, `GET /api/tickets/:id`, `GET /api/tickets/resumen`, `POST /api/tickets/:id/estado` |

Los errores responden `{ "error": "mensaje", "codigo": "VALIDACION" }` con el código HTTP que corresponde:
400 JSON mal formado, 404 no existe, 409 regla de negocio o conflicto, 413 cuerpo muy grande,
422 datos inválidos, 429 demasiadas peticiones, 503 base de datos no disponible.

## Ramas

- `main`: la base de calidad, sin fallas intencionales.
- `practica`: versión anterior con fallas sembradas a propósito para los ejercicios de depuración.

Ver `docs/guia-alumnos.md` antes de tocar código.
