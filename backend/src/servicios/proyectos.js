const c = require("../dominio/constantes");
const esquemas = require("../validacion/esquemas");
const { noEncontrado, reglaNegocio } = require("../errores");

function avanceActual(proyecto) {
  const ultimo = proyecto.avances[proyecto.avances.length - 1];
  return ultimo ? ultimo.porcentaje : 0;
}

// Servicio de proyectos. `reloj` devuelve la fecha actual y se inyecta para poder probar la salud del proyecto.
function crearServicioProyectos({ repos, reloj }) {
  const hoy = () => reloj().toISOString().slice(0, 10);

  // Un proyecto está en riesgo si ya pasó su fecha compromiso y no ha llegado al 100%
  function salud(p) {
    if (c.ESTADOS_PROYECTO_CERRADOS.includes(p.estado)) return "cerrado";
    if (p.fechaCompromiso && p.fechaCompromiso < hoy() && avanceActual(p) < 100) return "en riesgo";
    return "en tiempo";
  }

  const vista = (p) => ({
    ...p,
    avance: avanceActual(p),
    salud: salud(p),
    siguientesEstados: c.TRANSICIONES_PROYECTO[p.estado],
  });

  async function cargar(r, id) {
    const proyecto = await r.obtenerProyecto(id);
    if (!proyecto) throw noEncontrado("El proyecto", id);
    return proyecto;
  }

  // Bloquea el proyecto durante la transacción y lo devuelve; evita que dos cambios simultáneos se pisen
  async function cargarParaEscribir(r, id) {
    if (!(await r.bloquearProyecto(id))) throw noEncontrado("El proyecto", id);
    return cargar(r, id);
  }

  function exigirAbierto(proyecto, accion) {
    if (c.ESTADOS_PROYECTO_CERRADOS.includes(proyecto.estado)) {
      throw reglaNegocio(`No se puede ${accion} en un proyecto "${proyecto.estado}"`);
    }
  }

  return {
    async listar(filtros = {}) {
      const { estado } = esquemas.filtrosProyectos.parse(filtros);
      return (await repos.listarProyectos({ estado })).map(vista);
    },

    async obtener(id) {
      return vista(await cargar(repos, id));
    },

    async crear(datos) {
      const d = esquemas.proyectoNuevo.parse(datos);
      const equipo = [...new Set(d.equipo)].sort((a, b) => a - b);
      return repos.conTransaccion(async (r) => {
        if (!(await r.obtenerCliente(d.clienteId))) throw noEncontrado("El cliente", d.clienteId);
        const idsPersonas = [...new Set([d.responsableId, ...equipo])];
        const encontradas = await r.obtenerPersonas(idsPersonas);
        const faltantes = idsPersonas.filter((id) => !encontradas.some((p) => p.id === id));
        if (faltantes.length > 0) throw noEncontrado("La persona", faltantes.join(", "));
        return vista(await r.crearProyecto({ ...d, equipo }));
      });
    },

    async cambiarEstado(id, datos) {
      const { estado } = esquemas.cambioEstadoProyecto.parse(datos);
      return repos.conTransaccion(async (r) => {
        const proyecto = await cargarParaEscribir(r, id);
        if (proyecto.estado === estado) throw reglaNegocio(`El proyecto ya está en estado "${estado}"`);
        const permitidos = c.TRANSICIONES_PROYECTO[proyecto.estado];
        if (!permitidos.includes(estado)) {
          throw reglaNegocio(
            `No se puede pasar de "${proyecto.estado}" a "${estado}". Estados permitidos: ${permitidos.join(", ") || "ninguno"}`
          );
        }
        if (estado === "entregado") {
          const pendientes = proyecto.entregables.filter((e) => e.estado !== "entregado");
          if (pendientes.length > 0) {
            throw reglaNegocio(`No se puede entregar el proyecto: hay ${pendientes.length} entregable(s) sin entregar`);
          }
          if (avanceActual(proyecto) < 100) {
            throw reglaNegocio("No se puede entregar el proyecto con un avance menor a 100%");
          }
        }
        await r.actualizarEstadoProyecto(id, estado);
        return vista(await cargar(r, id));
      });
    },

    async registrarAvance(id, datos) {
      const d = esquemas.avanceNuevo.parse(datos);
      return repos.conTransaccion(async (r) => {
        const proyecto = await cargarParaEscribir(r, id);
        if (!c.ESTADOS_PROYECTO_CON_AVANCE.includes(proyecto.estado)) {
          throw reglaNegocio(`No se pueden registrar avances en un proyecto "${proyecto.estado}"`);
        }
        if ((await r.obtenerPersonas([d.autorId])).length === 0) throw noEncontrado("La persona", d.autorId);
        await r.agregarAvance(id, d);
        // El primer avance saca al proyecto de planeación
        if (proyecto.estado === "planeacion") await r.actualizarEstadoProyecto(id, "en_curso");
        return vista(await cargar(r, id));
      });
    },

    async agregarEntregable(id, datos) {
      const d = esquemas.entregableNuevo.parse(datos);
      return repos.conTransaccion(async (r) => {
        exigirAbierto(await cargarParaEscribir(r, id), "agregar entregables");
        await r.agregarEntregable(id, d);
        return vista(await cargar(r, id));
      });
    },

    async cambiarEstadoEntregable(id, entregableId, datos) {
      const { estado } = esquemas.cambioEstadoEntregable.parse(datos);
      return repos.conTransaccion(async (r) => {
        const proyecto = await cargarParaEscribir(r, id);
        exigirAbierto(proyecto, "modificar entregables");
        if (!proyecto.entregables.some((e) => e.id === entregableId)) throw noEncontrado("El entregable", entregableId);
        await r.actualizarEstadoEntregable(id, entregableId, estado);
        return vista(await cargar(r, id));
      });
    },

    async agregarDocumento(id, datos) {
      const d = esquemas.documentoNuevo.parse(datos);
      return repos.conTransaccion(async (r) => {
        exigirAbierto(await cargarParaEscribir(r, id), "agregar documentos");
        await r.agregarDocumento(id, d);
        return vista(await cargar(r, id));
      });
    },
  };
}

module.exports = { crearServicioProyectos };
