const { AREAS } = require("../dominio/constantes");
const esquemas = require("../validacion/esquemas");

function crearServicioOrganizacion({ repos }) {
  return {
    // Todas son async para que un error de validación sea siempre una promesa rechazada
    listarAreas: async () => [...AREAS],
    listarPersonas: async () => repos.listarPersonas(),
    crearPersona: async (datos) => repos.crearPersona(esquemas.personaNueva.parse(datos)),
    listarClientes: async () => repos.listarClientes(),
    crearCliente: async (datos) => repos.crearCliente(esquemas.clienteNuevo.parse(datos)),
  };
}

module.exports = { crearServicioOrganizacion };
