const { conflicto } = require("../errores");

const COLUMNAS_PERSONA = "id, nombre, rol, area";
const COLUMNAS_PROYECTO = `id, nombre, cliente_id AS "clienteId", responsable_id AS "responsableId", estado,
  inicio::text AS inicio, fecha_compromiso::text AS "fechaCompromiso", presupuesto::float8 AS presupuesto, creado`;
const COLUMNAS_TICKET = `id, titulo, descripcion, tipo, prioridad, area, reportado_por AS "reportadoPor", estado, creado`;

function agrupar(filas, clave) {
  const grupos = new Map();
  for (const fila of filas) {
    if (!grupos.has(fila[clave])) grupos.set(fila[clave], []);
    grupos.get(fila[clave]).push(fila);
  }
  return grupos;
}

// Repositorios sobre PostgreSQL. `db` puede ser la base completa o una transacción.
// Toda la interfaz es asíncrona y devuelve objetos planos con los nombres del dominio (camelCase).
function crearRepos(db) {
  const consultar = async (texto, parametros) => (await db.query(texto, parametros)).rows;
  const una = async (texto, parametros) => (await consultar(texto, parametros))[0] ?? null;

  async function hidratarProyectos(filas) {
    if (filas.length === 0) return [];
    const ids = filas.map((f) => f.id);
    const equipo = agrupar(
      await consultar(
        `SELECT proyecto_id AS "proyectoId", persona_id AS "personaId"
           FROM proyecto_equipo WHERE proyecto_id = ANY($1::int[]) ORDER BY persona_id`,
        [ids]
      ),
      "proyectoId"
    );
    const avances = agrupar(
      await consultar(
        `SELECT id, proyecto_id AS "proyectoId", fecha, porcentaje, nota, autor_id AS "autorId"
           FROM avances WHERE proyecto_id = ANY($1::int[]) ORDER BY id`,
        [ids]
      ),
      "proyectoId"
    );
    const entregables = agrupar(
      await consultar(
        `SELECT id, proyecto_id AS "proyectoId", nombre, fecha_limite::text AS "fechaLimite", estado
           FROM entregables WHERE proyecto_id = ANY($1::int[]) ORDER BY id`,
        [ids]
      ),
      "proyectoId"
    );
    const documentos = agrupar(
      await consultar(
        `SELECT id, proyecto_id AS "proyectoId", nombre, url, subido
           FROM documentos WHERE proyecto_id = ANY($1::int[]) ORDER BY id`,
        [ids]
      ),
      "proyectoId"
    );
    return filas.map((f) => ({
      ...f,
      equipo: (equipo.get(f.id) ?? []).map((e) => e.personaId),
      avances: (avances.get(f.id) ?? []).map(({ id, fecha, porcentaje, nota, autorId }) => ({ id, fecha, porcentaje, nota, autorId })),
      entregables: (entregables.get(f.id) ?? []).map(({ id, nombre, fechaLimite, estado }) => ({ id, nombre, fechaLimite, estado })),
      documentos: (documentos.get(f.id) ?? []).map(({ id, nombre, url, subido }) => ({ id, nombre, url, subido })),
    }));
  }

  async function hidratarTickets(filas) {
    if (filas.length === 0) return [];
    const historial = agrupar(
      await consultar(
        `SELECT ticket_id AS "ticketId", fecha, estado, comentario
           FROM ticket_historial WHERE ticket_id = ANY($1::int[]) ORDER BY id`,
        [filas.map((f) => f.id)]
      ),
      "ticketId"
    );
    return filas.map((f) => ({
      ...f,
      historial: (historial.get(f.id) ?? []).map(({ fecha, estado, comentario }) => ({ fecha, estado, comentario })),
    }));
  }

  const repos = {
    // Ejecuta `fn` con repositorios ligados a una transacción; si lanza, todo se revierte
    conTransaccion(fn) {
      return db.tx ? db.tx((tx) => fn(crearRepos(tx))) : fn(repos);
    },

    // ---- Personas ----
    listarPersonas: () => consultar(`SELECT ${COLUMNAS_PERSONA} FROM personas ORDER BY id`),
    obtenerPersonas: (ids) =>
      ids.length === 0
        ? Promise.resolve([])
        : consultar(`SELECT ${COLUMNAS_PERSONA} FROM personas WHERE id = ANY($1::int[]) ORDER BY id`, [ids]),
    crearPersona: ({ nombre, rol, area }) =>
      una(`INSERT INTO personas (nombre, rol, area) VALUES ($1, $2, $3) RETURNING ${COLUMNAS_PERSONA}`, [nombre, rol, area]),

    // ---- Clientes ----
    listarClientes: () => consultar("SELECT id, nombre, contacto FROM clientes ORDER BY id"),
    obtenerCliente: (id) => una("SELECT id, nombre, contacto FROM clientes WHERE id = $1", [id]),
    async crearCliente({ nombre, contacto }) {
      try {
        return await una("INSERT INTO clientes (nombre, contacto) VALUES ($1, $2) RETURNING id, nombre, contacto", [nombre, contacto]);
      } catch (err) {
        if (err.code === "23505") throw conflicto("Ya existe un cliente con ese nombre");
        throw err;
      }
    },

    // ---- Proyectos ----
    async listarProyectos({ estado } = {}) {
      const filas = await consultar(
        `SELECT ${COLUMNAS_PROYECTO} FROM proyectos WHERE ($1::text IS NULL OR estado = $1::text) ORDER BY id`,
        [estado ?? null]
      );
      return hidratarProyectos(filas);
    },
    async obtenerProyecto(id) {
      const filas = await consultar(`SELECT ${COLUMNAS_PROYECTO} FROM proyectos WHERE id = $1`, [id]);
      return (await hidratarProyectos(filas))[0] ?? null;
    },
    // Bloquea la fila del proyecto hasta el final de la transacción para evitar cambios simultáneos
    async bloquearProyecto(id) {
      return (await consultar("SELECT id FROM proyectos WHERE id = $1 FOR UPDATE", [id])).length > 0;
    },
    async crearProyecto({ nombre, clienteId, responsableId, equipo, inicio, fechaCompromiso, presupuesto }) {
      const fila = await una(
        `INSERT INTO proyectos (nombre, cliente_id, responsable_id, inicio, fecha_compromiso, presupuesto)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [nombre, clienteId, responsableId, inicio ?? null, fechaCompromiso ?? null, presupuesto]
      );
      if (equipo.length > 0) {
        await consultar(
          "INSERT INTO proyecto_equipo (proyecto_id, persona_id) SELECT $1::int, unnest($2::int[]) RETURNING persona_id",
          [fila.id, equipo]
        );
      }
      return repos.obtenerProyecto(fila.id);
    },
    async actualizarEstadoProyecto(id, estado) {
      await consultar("UPDATE proyectos SET estado = $2 WHERE id = $1 RETURNING id", [id, estado]);
    },
    agregarAvance: (proyectoId, { porcentaje, nota, autorId }) =>
      una(
        `INSERT INTO avances (proyecto_id, porcentaje, nota, autor_id) VALUES ($1, $2, $3, $4)
         RETURNING id, fecha, porcentaje, nota, autor_id AS "autorId"`,
        [proyectoId, porcentaje, nota, autorId]
      ),
    agregarEntregable: (proyectoId, { nombre, fechaLimite }) =>
      una(
        `INSERT INTO entregables (proyecto_id, nombre, fecha_limite) VALUES ($1, $2, $3)
         RETURNING id, nombre, fecha_limite::text AS "fechaLimite", estado`,
        [proyectoId, nombre, fechaLimite ?? null]
      ),
    async actualizarEstadoEntregable(proyectoId, entregableId, estado) {
      const filas = await consultar(
        "UPDATE entregables SET estado = $3 WHERE id = $2 AND proyecto_id = $1 RETURNING id",
        [proyectoId, entregableId, estado]
      );
      return filas.length > 0;
    },
    agregarDocumento: (proyectoId, { nombre, url }) =>
      una("INSERT INTO documentos (proyecto_id, nombre, url) VALUES ($1, $2, $3) RETURNING id, nombre, url, subido", [proyectoId, nombre, url]),

    // ---- Tickets ----
    async listarTickets({ area, estado } = {}) {
      const filas = await consultar(
        `SELECT ${COLUMNAS_TICKET} FROM tickets
          WHERE ($1::text IS NULL OR area = $1::text) AND ($2::text IS NULL OR estado = $2::text)
          ORDER BY id`,
        [area ?? null, estado ?? null]
      );
      return hidratarTickets(filas);
    },
    async obtenerTicket(id) {
      const filas = await consultar(`SELECT ${COLUMNAS_TICKET} FROM tickets WHERE id = $1`, [id]);
      return (await hidratarTickets(filas))[0] ?? null;
    },
    async bloquearTicket(id) {
      return (await consultar("SELECT id FROM tickets WHERE id = $1 FOR UPDATE", [id])).length > 0;
    },
    async crearTicket({ titulo, descripcion, tipo, prioridad, area, reportadoPor }) {
      const fila = await una(
        `INSERT INTO tickets (titulo, descripcion, tipo, prioridad, area, reportado_por)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [titulo, descripcion, tipo, prioridad, area, reportadoPor]
      );
      await consultar(
        "INSERT INTO ticket_historial (ticket_id, estado, comentario) VALUES ($1, 'abierto', 'Ticket creado') RETURNING id",
        [fila.id]
      );
      return repos.obtenerTicket(fila.id);
    },
    async actualizarEstadoTicket(id, estado, comentario) {
      await consultar("UPDATE tickets SET estado = $2, actualizado = now() WHERE id = $1 RETURNING id", [id, estado]);
      await consultar("INSERT INTO ticket_historial (ticket_id, estado, comentario) VALUES ($1, $2, $3) RETURNING id", [id, estado, comentario]);
      return repos.obtenerTicket(id);
    },
    // Devuelve { QA: 2, Testing: 0, ... } solo con las áreas que tienen tickets activos
    async contarTicketsActivosPorArea() {
      const filas = await consultar(
        `SELECT area, count(*)::int AS total FROM tickets
          WHERE estado IN ('abierto', 'en_proceso') GROUP BY area`
      );
      return Object.fromEntries(filas.map((f) => [f.area, f.total]));
    },
  };
  return repos;
}

module.exports = { crearRepos };
