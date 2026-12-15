-- Esquema inicial de la plataforma IS&BI.
-- Las restricciones CHECK repiten las reglas del dominio para que la base de datos
-- rechace datos inválidos aunque lleguen por otro camino que no sea la API.

CREATE TABLE personas (
  id      SERIAL PRIMARY KEY,
  nombre  TEXT NOT NULL CHECK (length(btrim(nombre)) > 0),
  rol     TEXT NOT NULL DEFAULT '',
  area    TEXT NOT NULL CHECK (area IN (
            'Dirección general', 'Dirección de proyectos', 'Ventas',
            'Desarrollo', 'QA', 'Testing', 'UI/UX')),
  creado  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE clientes (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL CHECK (length(btrim(nombre)) > 0),
  contacto  TEXT NOT NULL DEFAULT '',
  creado    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX clientes_nombre_unico ON clientes (lower(nombre));

CREATE TABLE proyectos (
  id                SERIAL PRIMARY KEY,
  nombre            TEXT NOT NULL CHECK (length(btrim(nombre)) > 0),
  cliente_id        INTEGER NOT NULL REFERENCES clientes (id),
  responsable_id    INTEGER NOT NULL REFERENCES personas (id),
  estado            TEXT NOT NULL DEFAULT 'planeacion'
                    CHECK (estado IN ('planeacion', 'en_curso', 'en_pausa', 'entregado', 'cancelado')),
  inicio            DATE,
  fecha_compromiso  DATE,
  presupuesto       NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (presupuesto >= 0),
  creado            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (inicio IS NULL OR fecha_compromiso IS NULL OR fecha_compromiso >= inicio)
);
CREATE INDEX proyectos_estado_idx ON proyectos (estado);
CREATE INDEX proyectos_cliente_idx ON proyectos (cliente_id);
CREATE INDEX proyectos_responsable_idx ON proyectos (responsable_id);

CREATE TABLE proyecto_equipo (
  proyecto_id  INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  persona_id   INTEGER NOT NULL REFERENCES personas (id),
  PRIMARY KEY (proyecto_id, persona_id)
);
CREATE INDEX proyecto_equipo_persona_idx ON proyecto_equipo (persona_id);

CREATE TABLE avances (
  id           SERIAL PRIMARY KEY,
  proyecto_id  INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  porcentaje   SMALLINT NOT NULL CHECK (porcentaje BETWEEN 0 AND 100),
  nota         TEXT NOT NULL DEFAULT '',
  autor_id     INTEGER NOT NULL REFERENCES personas (id),
  fecha        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX avances_proyecto_idx ON avances (proyecto_id);

CREATE TABLE entregables (
  id             SERIAL PRIMARY KEY,
  proyecto_id    INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  nombre         TEXT NOT NULL CHECK (length(btrim(nombre)) > 0),
  fecha_limite   DATE,
  estado         TEXT NOT NULL DEFAULT 'pendiente'
                 CHECK (estado IN ('pendiente', 'en_proceso', 'entregado'))
);
CREATE INDEX entregables_proyecto_idx ON entregables (proyecto_id);

CREATE TABLE documentos (
  id           SERIAL PRIMARY KEY,
  proyecto_id  INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  nombre       TEXT NOT NULL CHECK (length(btrim(nombre)) > 0),
  url          TEXT NOT NULL CHECK (url ~* '^https?://'),
  subido       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX documentos_proyecto_idx ON documentos (proyecto_id);

CREATE TABLE tickets (
  id            SERIAL PRIMARY KEY,
  titulo        TEXT NOT NULL CHECK (length(btrim(titulo)) > 0),
  descripcion   TEXT NOT NULL DEFAULT '',
  tipo          TEXT NOT NULL CHECK (tipo IN ('bug', 'mejora', 'tarea')),
  prioridad     TEXT NOT NULL CHECK (prioridad IN ('baja', 'media', 'alta', 'critica')),
  area          TEXT NOT NULL CHECK (area IN ('QA', 'Testing', 'UI/UX', 'Desarrollo')),
  reportado_por TEXT NOT NULL DEFAULT 'Anónimo',
  estado        TEXT NOT NULL DEFAULT 'abierto'
                CHECK (estado IN ('abierto', 'en_proceso', 'resuelto', 'cerrado')),
  creado        TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tickets_area_estado_idx ON tickets (area, estado);

CREATE TABLE ticket_historial (
  id          SERIAL PRIMARY KEY,
  ticket_id   INTEGER NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
  estado      TEXT NOT NULL,
  comentario  TEXT NOT NULL DEFAULT '',
  fecha       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ticket_historial_ticket_idx ON ticket_historial (ticket_id);
