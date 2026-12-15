const { crearDb } = require("../../src/db/pool");
const { migrar } = require("../../src/db/migrar");
const { crearRepos } = require("../../src/repos/postgres");

const TABLAS = "personas, clientes, proyectos, proyecto_equipo, avances, entregables, documentos, tickets, ticket_historial";

// Las pruebas borran el esquema completo, así que se niegan a correr contra una base que no parezca de pruebas
function exigirBaseDePruebas(url) {
  const nombre = new URL(url).pathname.replace(/^\//, "");
  if (!/(_test|_pruebas)$/.test(nombre)) {
    throw new Error(`Por seguridad, la base de pruebas debe terminar en _test o _pruebas (recibida: "${nombre}")`);
  }
}

// Base limpia con todas las migraciones aplicadas
async function crearEntornoPostgres() {
  const url = process.env.DATABASE_URL_PRUEBAS;
  exigirBaseDePruebas(url);
  const db = crearDb(url);
  await db.query("DROP SCHEMA public CASCADE");
  await db.query("CREATE SCHEMA public");
  await migrar(db);
  return {
    db,
    repos: crearRepos(db),
    reiniciar: () => db.query(`TRUNCATE ${TABLAS} RESTART IDENTITY CASCADE`),
    cerrar: () => db.cerrar(),
  };
}

const hayBaseDePruebas = () => Boolean(process.env.DATABASE_URL_PRUEBAS);

module.exports = { crearEntornoPostgres, hayBaseDePruebas, exigirBaseDePruebas, TABLAS };
