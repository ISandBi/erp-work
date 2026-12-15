const { describe, test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoPostgres, hayBaseDePruebas } = require("./ayudas");
const { crearServicios } = require("../../src/servicios");
const { esperarCodigo, sembrarBasico, proyectoBase } = require("../ayudas/comunes");

if (!hayBaseDePruebas()) {
  test("integración omitida: define DATABASE_URL_PRUEBAS", { skip: true }, () => {});
} else {
  describe("concurrencia sobre PostgreSQL", () => {
    let entorno;
    let servicios;
    before(async () => {
      entorno = await crearEntornoPostgres();
      servicios = crearServicios({ repos: entorno.repos });
    });
    beforeEach(() => entorno.reiniciar());
    after(() => entorno.cerrar());


    // Mantiene el bloqueo de una fila en una transacción abierta y comprueba que la operación del servicio
    // espera a que se libere. Sin FOR UPDATE la operación terminaría de inmediato y la prueba fallaría.
    async function comprobarQueEspera({ bloquear, operacion, esperado }) {
      let liberar;
      const detenido = new Promise((resolver) => (liberar = resolver));
      let tomado;
      const cerrojoTomado = new Promise((resolver) => (tomado = resolver));
      const bloqueador = entorno.repos.conTransaccion(async (r) => {
        await bloquear(r);
        tomado();
        await detenido;
      });
      await cerrojoTomado;
      let terminada = false;
      const intento = operacion().then(() => {
        terminada = true;
      });
      try {
        await new Promise((resolver) => setTimeout(resolver, 400));
        assert.equal(terminada, false, "la operación no esperó al bloqueo de la fila");
      } finally {
        // Siempre se libera el bloqueo, aunque la aserción falle, para no dejar la transacción abierta
        liberar();
        await bloqueador;
        await intento.catch(() => {});
      }
      await esperado();
    }

    test("cambiar el estado de un ticket espera a que se libere el bloqueo de su fila", async () => {
      const t = await servicios.tickets.crear({ titulo: "Bloqueo", area: "QA" });
      await servicios.tickets.cambiarEstado(t.id, { estado: "en_proceso" });
      await comprobarQueEspera({
        bloquear: (r) => r.bloquearTicket(t.id),
        operacion: () => servicios.tickets.cambiarEstado(t.id, { estado: "resuelto" }),
        esperado: async () => assert.equal((await servicios.tickets.obtener(t.id)).estado, "resuelto"),
      });
    });

    test("registrar un avance espera a que se libere el bloqueo de la fila del proyecto", async () => {
      const base = await sembrarBasico(servicios);
      const p = await servicios.proyectos.crear(proyectoBase(base));
      await comprobarQueEspera({
        bloquear: (r) => r.bloquearProyecto(p.id),
        operacion: () => servicios.proyectos.registrarAvance(p.id, { porcentaje: 30, autorId: base.lider.id }),
        esperado: async () => assert.equal((await servicios.proyectos.obtener(p.id)).avance, 30),
      });
    });

    test("dos cambios de estado simultáneos sobre el mismo ticket no pueden ganar los dos", async () => {
      const t = await servicios.tickets.crear({ titulo: "Carrera", area: "QA" });
      await servicios.tickets.cambiarEstado(t.id, { estado: "en_proceso" });
      // Desde "en_proceso" ambos destinos son válidos por separado, pero tras el primero el segundo deja de serlo
      const resultados = await Promise.allSettled([
        servicios.tickets.cambiarEstado(t.id, { estado: "resuelto" }),
        servicios.tickets.cambiarEstado(t.id, { estado: "abierto" }),
      ]);
      assert.equal(resultados.filter((r) => r.status === "fulfilled").length, 1);
      const rechazado = resultados.find((r) => r.status === "rejected");
      await esperarCodigo(Promise.reject(rechazado.reason), "REGLA_DE_NEGOCIO");
      assert.equal((await servicios.tickets.obtener(t.id)).historial.length, 3);
    });

    test("varios avances simultáneos se registran todos y el proyecto sale de planeación una sola vez", async () => {
      const base = await sembrarBasico(servicios);
      const p = await servicios.proyectos.crear(proyectoBase(base));
      await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          servicios.proyectos.registrarAvance(p.id, { porcentaje: 10 + i, autorId: base.lider.id })
        )
      );
      const final = await servicios.proyectos.obtener(p.id);
      assert.equal(final.avances.length, 8);
      assert.equal(final.estado, "en_curso");
    });
  });
}
