const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoPostgres, hayBaseDePruebas, exigirBaseDePruebas } = require("./ayudas");
const { crearDb } = require("../../src/db/pool");
const { migrar } = require("../../src/db/migrar");
const { sembrar } = require("../../src/db/seed");

if (!hayBaseDePruebas()) {
  test("integración omitida: define DATABASE_URL_PRUEBAS", { skip: true }, () => {});
} else {
  describe("migraciones, semilla y restricciones de la base de datos", () => {
    let entorno;
    before(async () => {
      entorno = await crearEntornoPostgres();
    });
    after(async () => {
      await entorno.cerrar();
    });

    test("las migraciones son idempotentes: la segunda ejecución no aplica nada", async () => {
      assert.deepEqual(await migrar(entorno.db), []);
      const { rows } = await entorno.db.query("SELECT version FROM schema_migrations ORDER BY version");
      assert.deepEqual(rows.map((r) => r.version), ["001_inicial.sql"]);
    });

    test("la semilla carga datos una sola vez", async () => {
      await entorno.reiniciar();
      assert.equal(await sembrar(entorno.db), true);
      assert.equal(await sembrar(entorno.db), false);
      const proyectos = await entorno.repos.listarProyectos();
      assert.equal(proyectos.length, 1);
      assert.equal(proyectos[0].avances[0].porcentaje, 20);
      assert.equal(proyectos[0].equipo.length, 3);
    });

    test("la propia base de datos rechaza datos inválidos aunque no pasen por la API", async () => {
      const { db } = entorno;
      const rechaza = (sql, codigo) => assert.rejects(db.query(sql), (err) => err.code === codigo);
      await rechaza("INSERT INTO avances (proyecto_id, porcentaje, autor_id) VALUES (1, 150, 1)", "23514");
      await rechaza("INSERT INTO personas (nombre, area) VALUES ('X', 'Cocina')", "23514");
      await rechaza("INSERT INTO documentos (proyecto_id, nombre, url) VALUES (1, 'd', 'javascript:alert(1)')", "23514");
      await rechaza("INSERT INTO proyectos (nombre, cliente_id, responsable_id) VALUES ('X', 999, 999)", "23503");
      await rechaza("INSERT INTO proyectos (nombre, cliente_id, responsable_id, inicio, fecha_compromiso) VALUES ('X', 1, 1, '2026-12-01', '2026-11-01')", "23514");
    });

    test("se niega a correr contra una base que no sea de pruebas", () => {
      assert.throws(() => exigirBaseDePruebas("postgres://u:p@localhost/erp"), /_test/);
      assert.doesNotThrow(() => exigirBaseDePruebas("postgres://u:p@localhost/erp_test"));
    });
  });
}
