const { conflicto } = require("../../src/errores");

// Implementación en memoria de la misma interfaz que repos/postgres.js.
// Sirve para probar las reglas de negocio sin base de datos; el contrato compartido
// (test/contrato/contratoRepos.js) garantiza que ambas implementaciones se comporten igual.
function crearReposMemoria() {
  const vacio = () => ({ personas: [], clientes: [], proyectos: [], tickets: [], seq: {} });
  let estado = vacio();
  const siguiente = (nombre) => (estado.seq[nombre] = (estado.seq[nombre] ?? 0) + 1);
  const copia = (valor) => structuredClone(valor);
  const ahora = () => new Date().toISOString();
  const proyecto = (id) => estado.proyectos.find((p) => p.id === id);
  const ticket = (id) => estado.tickets.find((t) => t.id === id);

  const repos = {
    // Si `fn` lanza, se restaura el estado anterior (igual que ROLLBACK en la base de datos)
    async conTransaccion(fn) {
      const respaldo = copia(estado);
      try {
        return await fn(repos);
      } catch (err) {
        estado = respaldo;
        throw err;
      }
    },
    async reiniciar() {
      estado = vacio();
    },
    async cerrar() {},

    async listarPersonas() {
      return copia(estado.personas);
    },
    async obtenerPersonas(ids) {
      return copia(estado.personas.filter((p) => ids.includes(p.id)));
    },
    async crearPersona({ nombre, rol, area }) {
      const persona = { id: siguiente("persona"), nombre, rol, area };
      estado.personas.push(persona);
      return copia(persona);
    },

    async listarClientes() {
      return copia(estado.clientes);
    },
    async obtenerCliente(id) {
      return copia(estado.clientes.find((c) => c.id === id) ?? null);
    },
    async crearCliente({ nombre, contacto }) {
      if (estado.clientes.some((c) => c.nombre.toLowerCase() === nombre.toLowerCase())) {
        throw conflicto("Ya existe un cliente con ese nombre");
      }
      const cliente = { id: siguiente("cliente"), nombre, contacto };
      estado.clientes.push(cliente);
      return copia(cliente);
    },

    async listarProyectos({ estado: filtro } = {}) {
      return copia(estado.proyectos.filter((p) => !filtro || p.estado === filtro));
    },
    async obtenerProyecto(id) {
      return copia(proyecto(id) ?? null);
    },
    async bloquearProyecto(id) {
      return Boolean(proyecto(id));
    },
    async crearProyecto({ nombre, clienteId, responsableId, equipo, inicio, fechaCompromiso, presupuesto }) {
      const nuevo = {
        id: siguiente("proyecto"),
        nombre,
        clienteId,
        responsableId,
        estado: "planeacion",
        inicio: inicio ?? null,
        fechaCompromiso: fechaCompromiso ?? null,
        presupuesto,
        creado: ahora(),
        equipo: [...equipo].sort((a, b) => a - b),
        avances: [],
        entregables: [],
        documentos: [],
      };
      estado.proyectos.push(nuevo);
      return copia(nuevo);
    },
    async actualizarEstadoProyecto(id, nuevoEstado) {
      proyecto(id).estado = nuevoEstado;
    },
    async agregarAvance(proyectoId, { porcentaje, nota, autorId }) {
      const avance = { id: siguiente("avance"), fecha: ahora(), porcentaje, nota, autorId };
      proyecto(proyectoId).avances.push(avance);
      return copia(avance);
    },
    async agregarEntregable(proyectoId, { nombre, fechaLimite }) {
      const entregable = { id: siguiente("entregable"), nombre, fechaLimite: fechaLimite ?? null, estado: "pendiente" };
      proyecto(proyectoId).entregables.push(entregable);
      return copia(entregable);
    },
    async actualizarEstadoEntregable(proyectoId, entregableId, nuevoEstado) {
      const entregable = proyecto(proyectoId)?.entregables.find((e) => e.id === entregableId);
      if (!entregable) return false;
      entregable.estado = nuevoEstado;
      return true;
    },
    async agregarDocumento(proyectoId, { nombre, url }) {
      const documento = { id: siguiente("documento"), nombre, url, subido: ahora() };
      proyecto(proyectoId).documentos.push(documento);
      return copia(documento);
    },

    async listarTickets({ area, estado: filtro } = {}) {
      return copia(estado.tickets.filter((t) => (!area || t.area === area) && (!filtro || t.estado === filtro)));
    },
    async obtenerTicket(id) {
      return copia(ticket(id) ?? null);
    },
    async bloquearTicket(id) {
      return Boolean(ticket(id));
    },
    async crearTicket({ titulo, descripcion, tipo, prioridad, area, reportadoPor }) {
      const nuevo = {
        id: siguiente("ticket"),
        titulo,
        descripcion,
        tipo,
        prioridad,
        area,
        reportadoPor,
        estado: "abierto",
        creado: ahora(),
        historial: [{ fecha: ahora(), estado: "abierto", comentario: "Ticket creado" }],
      };
      estado.tickets.push(nuevo);
      return copia(nuevo);
    },
    async actualizarEstadoTicket(id, nuevoEstado, comentario) {
      const t = ticket(id);
      t.estado = nuevoEstado;
      t.historial.push({ fecha: ahora(), estado: nuevoEstado, comentario });
      return copia(t);
    },
    async contarTicketsActivosPorArea() {
      const conteo = {};
      for (const t of estado.tickets) {
        if (t.estado === "abierto" || t.estado === "en_proceso") conteo[t.area] = (conteo[t.area] ?? 0) + 1;
      }
      return conteo;
    },
  };
  return repos;
}

module.exports = { crearReposMemoria };
