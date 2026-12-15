const { crearServicioOrganizacion } = require("./organizacion");
const { crearServicioProyectos } = require("./proyectos");
const { crearServicioTickets } = require("./tickets");
const { crearServicioReportes } = require("./reportes");

// Arma todos los servicios sobre un conjunto de repositorios.
// `reloj` permite fijar la fecha en las pruebas.
function crearServicios({ repos, reloj = () => new Date() }) {
  const organizacion = crearServicioOrganizacion({ repos });
  const proyectos = crearServicioProyectos({ repos, reloj });
  const tickets = crearServicioTickets({ repos });
  const reportes = crearServicioReportes({ proyectos, tickets });
  return { organizacion, proyectos, tickets, reportes };
}

module.exports = { crearServicios };
