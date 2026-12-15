const { describe, test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");

// Contrato que deben cumplir TODAS las implementaciones de repositorios (memoria y PostgreSQL).
// `crearEntorno` devuelve { repos, reiniciar(), cerrar() }.
function definirContrato(nombre, crearEntorno) {
  describe(`contrato de repositorios: ${nombre}`, () => {
    let entorno;
    let repos;

    before(async () => {
      entorno = await crearEntorno();
    });
    beforeEach(async () => {
      await entorno.reiniciar();
      repos = entorno.repos;
    });
    after(async () => {
      await entorno.cerrar();
    });

    const nuevaPersona = (nombre = "Ana", area = "Desarrollo") => repos.crearPersona({ nombre, rol: "Rol", area });
    let contador = 0;
    async function nuevoProyecto(extra = {}) {
      const responsable = await nuevaPersona();
      contador += 1;
      const cliente = await repos.crearCliente({ nombre: `Cliente ${contador}`, contacto: "" });
      return repos.crearProyecto({
        nombre: "Portal",
        clienteId: cliente.id,
        responsableId: responsable.id,
        equipo: [responsable.id],
        inicio: "2026-11-01",
        fechaCompromiso: "2026-12-31",
        presupuesto: 1500.5,
        ...extra,
      });
    }

    test("crea y lista personas con identificadores numéricos", async () => {
      const ana = await nuevaPersona("Ana");
      const beto = await nuevaPersona("Beto", "QA");
      assert.equal(typeof ana.id, "number");
      assert.deepEqual((await repos.listarPersonas()).map((p) => p.nombre), ["Ana", "Beto"]);
      assert.equal(beto.area, "QA");
    });

    test("obtenerPersonas devuelve solo las que existen", async () => {
      const ana = await nuevaPersona("Ana");
      assert.deepEqual((await repos.obtenerPersonas([ana.id, 9999])).map((p) => p.id), [ana.id]);
      assert.deepEqual(await repos.obtenerPersonas([]), []);
    });

    test("un cliente duplicado, sin importar mayúsculas, produce un conflicto", async () => {
      await repos.crearCliente({ nombre: "Acme", contacto: "" });
      await assert.rejects(repos.crearCliente({ nombre: "ACME", contacto: "x" }), (err) => err.codigo === "CONFLICTO");
      assert.equal(await repos.obtenerCliente(9999), null);
    });

    test("crea un proyecto completo con sus valores y listas vacías", async () => {
      const p = await nuevoProyecto();
      assert.equal(p.estado, "planeacion");
      assert.equal(p.inicio, "2026-11-01");
      assert.equal(p.fechaCompromiso, "2026-12-31");
      assert.equal(p.presupuesto, 1500.5);
      assert.deepEqual(p.equipo, [p.responsableId]);
      assert.deepEqual([p.avances, p.entregables, p.documentos], [[], [], []]);
    });

    test("un proyecto sin fechas las devuelve como null", async () => {
      const p = await nuevoProyecto({ inicio: undefined, fechaCompromiso: undefined });
      assert.equal(p.inicio, null);
      assert.equal(p.fechaCompromiso, null);
    });

    test("obtenerProyecto y bloquearProyecto distinguen lo que no existe", async () => {
      const p = await nuevoProyecto();
      assert.equal((await repos.obtenerProyecto(p.id)).id, p.id);
      assert.equal(await repos.obtenerProyecto(9999), null);
      assert.equal(await repos.bloquearProyecto(p.id), true);
      assert.equal(await repos.bloquearProyecto(9999), false);
    });

    test("los avances conservan el orden de registro", async () => {
      const p = await nuevoProyecto();
      await repos.agregarAvance(p.id, { porcentaje: 10, nota: "uno", autorId: p.responsableId });
      await repos.agregarAvance(p.id, { porcentaje: 40, nota: "dos", autorId: p.responsableId });
      const recargado = await repos.obtenerProyecto(p.id);
      assert.deepEqual(recargado.avances.map((a) => a.porcentaje), [10, 40]);
      assert.equal(recargado.avances[1].autorId, p.responsableId);
    });

    test("agrega entregables y cambia su estado solo dentro de su proyecto", async () => {
      const p = await nuevoProyecto();
      const otro = await nuevoProyecto({ nombre: "Otro" });
      const e = await repos.agregarEntregable(p.id, { nombre: "Prototipo" });
      assert.equal(e.estado, "pendiente");
      assert.equal(e.fechaLimite, null);
      assert.equal(await repos.actualizarEstadoEntregable(otro.id, e.id, "entregado"), false);
      assert.equal(await repos.actualizarEstadoEntregable(p.id, e.id, "entregado"), true);
      assert.equal((await repos.obtenerProyecto(p.id)).entregables[0].estado, "entregado");
    });

    test("agrega documentos al proyecto", async () => {
      const p = await nuevoProyecto();
      await repos.agregarDocumento(p.id, { nombre: "Repo", url: "https://github.com/ISandBi/erp-work" });
      assert.equal((await repos.obtenerProyecto(p.id)).documentos[0].url, "https://github.com/ISandBi/erp-work");
    });

    test("listarProyectos filtra por estado", async () => {
      const a = await nuevoProyecto();
      await nuevoProyecto({ nombre: "B" });
      await repos.actualizarEstadoProyecto(a.id, "en_curso");
      assert.equal((await repos.listarProyectos()).length, 2);
      assert.deepEqual((await repos.listarProyectos({ estado: "en_curso" })).map((p) => p.id), [a.id]);
    });

    test("un ticket nuevo nace abierto con su primer registro de historial", async () => {
      const t = await repos.crearTicket({ titulo: "Falla", descripcion: "", tipo: "bug", prioridad: "alta", area: "QA", reportadoPor: "Ana" });
      assert.equal(t.estado, "abierto");
      assert.equal(t.historial.length, 1);
      assert.equal(t.historial[0].comentario, "Ticket creado");
    });

    test("cambiar el estado de un ticket agrega un registro al historial", async () => {
      const t = await repos.crearTicket({ titulo: "Falla", descripcion: "", tipo: "bug", prioridad: "media", area: "QA", reportadoPor: "Ana" });
      const actualizado = await repos.actualizarEstadoTicket(t.id, "en_proceso", "Lo tomo yo");
      assert.equal(actualizado.estado, "en_proceso");
      assert.deepEqual(actualizado.historial.map((h) => h.estado), ["abierto", "en_proceso"]);
      assert.equal(await repos.obtenerTicket(9999), null);
      assert.equal(await repos.bloquearTicket(t.id), true);
      assert.equal(await repos.bloquearTicket(9999), false);
    });

    test("filtra tickets por área y estado y cuenta solo los activos", async () => {
      const base = { descripcion: "", tipo: "bug", prioridad: "media", reportadoPor: "Ana" };
      const a = await repos.crearTicket({ ...base, titulo: "A", area: "QA" });
      await repos.crearTicket({ ...base, titulo: "B", area: "QA" });
      await repos.crearTicket({ ...base, titulo: "C", area: "Desarrollo" });
      await repos.actualizarEstadoTicket(a.id, "en_proceso", "");
      await repos.actualizarEstadoTicket(a.id, "resuelto", "");
      assert.equal((await repos.listarTickets({ area: "QA" })).length, 2);
      assert.equal((await repos.listarTickets({ estado: "resuelto" })).length, 1);
      assert.deepEqual(await repos.contarTicketsActivosPorArea(), { QA: 1, Desarrollo: 1 });
    });

    test("conTransaccion confirma los cambios y devuelve el resultado", async () => {
      const resultado = await repos.conTransaccion(async (r) => (await r.crearPersona({ nombre: "Ana", rol: "", area: "QA" })).id);
      assert.equal(typeof resultado, "number");
      assert.equal((await repos.listarPersonas()).length, 1);
    });

    test("conTransaccion revierte todo si ocurre un error", async () => {
      await assert.rejects(
        repos.conTransaccion(async (r) => {
          await r.crearPersona({ nombre: "Ana", rol: "", area: "QA" });
          throw new Error("falla a media transacción");
        }),
        /falla a media transacción/
      );
      assert.deepEqual(await repos.listarPersonas(), []);
    });
  });
}

module.exports = { definirContrato };
