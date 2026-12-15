const { test } = require("node:test");
const { definirContrato } = require("../contrato/contratoRepos");
const { crearEntornoPostgres, hayBaseDePruebas } = require("./ayudas");

if (hayBaseDePruebas()) {
  definirContrato("postgres", crearEntornoPostgres);
} else {
  test("integración omitida: define DATABASE_URL_PRUEBAS para probar contra PostgreSQL", { skip: true }, () => {});
}
