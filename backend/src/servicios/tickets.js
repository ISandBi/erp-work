const c = require("../dominio/constantes");
const esquemas = require("../validacion/esquemas");
const { noEncontrado, reglaNegocio } = require("../errores");

function crearServicioTickets({ repos }) {
  const vista = (t) => ({ ...t, siguientesEstados: c.TRANSICIONES_TICKET[t.estado] });

  return {
    async listar(filtros = {}) {
      return (await repos.listarTickets(esquemas.filtrosTickets.parse(filtros))).map(vista);
    },

    async obtener(id) {
      const ticket = await repos.obtenerTicket(id);
      if (!ticket) throw noEncontrado("El ticket", id);
      return vista(ticket);
    },

    async crear(datos) {
      const d = esquemas.ticketNuevo.parse(datos);
      return vista(await repos.conTransaccion((r) => r.crearTicket(d)));
    },

    // Cada cambio de estado respeta las transiciones permitidas y queda en el historial
    async cambiarEstado(id, datos) {
      const { estado, comentario } = esquemas.cambioEstadoTicket.parse(datos);
      return repos.conTransaccion(async (r) => {
        if (!(await r.bloquearTicket(id))) throw noEncontrado("El ticket", id);
        const ticket = await r.obtenerTicket(id);
        if (ticket.estado === estado) throw reglaNegocio(`El ticket ya está en estado "${estado}"`);
        const permitidos = c.TRANSICIONES_TICKET[ticket.estado];
        if (!permitidos.includes(estado)) {
          throw reglaNegocio(
            `No se puede pasar de "${ticket.estado}" a "${estado}". Estados permitidos: ${permitidos.join(", ") || "ninguno"}`
          );
        }
        return vista(await r.actualizarEstadoTicket(id, estado, comentario));
      });
    },

    // Tickets activos (abiertos o en proceso) por cada área que recibe incidencias
    async resumenPorArea() {
      const conteo = await repos.contarTicketsActivosPorArea();
      return c.AREAS_TICKET.map((area) => ({ area, abiertos: conteo[area] ?? 0 }));
    },
  };
}

module.exports = { crearServicioTickets };
