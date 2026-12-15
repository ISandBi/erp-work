const express = require("express");
const { noDisponible, validacion } = require("../errores");

const ID_MAXIMO = 2147483647;

// Convierte un parámetro de la URL en un identificador válido
function idDe(valor, etiqueta) {
  const n = /^\d+$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(n) || n < 1 || n > ID_MAXIMO) throw validacion(`${etiqueta} no es válido`);
  return n;
}

// Envuelve un manejador: lo que devuelve se envía como JSON y cualquier error pasa al manejador central
const responder = (fn, estado = 200) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req))
    .then((datos) => res.status(estado).json(datos))
    .catch(next);
};

function crearRutas({ servicios, verificarDb }) {
  const r = express.Router();
  const { organizacion, proyectos, tickets, reportes } = servicios;

  // Salud: "salud" indica que el proceso vive; "salud/listo" que puede atender (base de datos disponible)
  r.get("/salud", (req, res) => res.json({ estado: "ok" }));
  r.get(
    "/salud/listo",
    responder(async () => {
      try {
        await verificarDb();
      } catch {
        throw noDisponible("La base de datos no responde");
      }
      return { estado: "listo" };
    })
  );

  r.get("/resumen", responder(() => reportes.resumen()));

  r.get("/areas", responder(() => organizacion.listarAreas()));
  r.get("/personas", responder(() => organizacion.listarPersonas()));
  r.post("/personas", responder((req) => organizacion.crearPersona(req.body), 201));
  r.get("/clientes", responder(() => organizacion.listarClientes()));
  r.post("/clientes", responder((req) => organizacion.crearCliente(req.body), 201));

  r.get("/proyectos", responder((req) => proyectos.listar({ estado: req.query.estado })));
  r.post("/proyectos", responder((req) => proyectos.crear(req.body), 201));
  r.get("/proyectos/:id", responder((req) => proyectos.obtener(idDe(req.params.id, "El proyecto"))));
  r.post("/proyectos/:id/estado", responder((req) => proyectos.cambiarEstado(idDe(req.params.id, "El proyecto"), req.body)));
  r.post("/proyectos/:id/avances", responder((req) => proyectos.registrarAvance(idDe(req.params.id, "El proyecto"), req.body), 201));
  r.post("/proyectos/:id/entregables", responder((req) => proyectos.agregarEntregable(idDe(req.params.id, "El proyecto"), req.body), 201));
  r.post(
    "/proyectos/:id/entregables/:entregableId/estado",
    responder((req) =>
      proyectos.cambiarEstadoEntregable(idDe(req.params.id, "El proyecto"), idDe(req.params.entregableId, "El entregable"), req.body)
    )
  );
  r.post("/proyectos/:id/documentos", responder((req) => proyectos.agregarDocumento(idDe(req.params.id, "El proyecto"), req.body), 201));

  r.get("/tickets", responder((req) => tickets.listar({ area: req.query.area, estado: req.query.estado })));
  r.post("/tickets", responder((req) => tickets.crear(req.body), 201));
  r.get("/tickets/resumen", responder(() => tickets.resumenPorArea()));
  r.get("/tickets/:id", responder((req) => tickets.obtener(idDe(req.params.id, "El ticket"))));
  r.post("/tickets/:id/estado", responder((req) => tickets.cambiarEstado(idDe(req.params.id, "El ticket"), req.body)));

  return r;
}

module.exports = { crearRutas };
