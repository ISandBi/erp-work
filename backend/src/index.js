const { leerConfig } = require("./config");
const { crearLog } = require("./log");
const { crearDb } = require("./db/pool");
const { migrar } = require("./db/migrar");
const { sembrar } = require("./db/seed");
const { crearRepos } = require("./repos/postgres");
const { crearServicios } = require("./servicios");
const { crearApp } = require("./http/app");

async function main() {
  const config = leerConfig();
  const log = crearLog();
  if (!config.databaseUrl) {
    throw new Error("Falta DATABASE_URL. Copia backend/.env.example a backend/.env o define la variable de entorno.");
  }

  const db = crearDb(config.databaseUrl);
  if (config.migrarAlArrancar) {
    const aplicadas = await migrar(db);
    log.info("migraciones", { aplicadas });
  }
  if (config.sembrarDemo && (await sembrar(db))) log.info("datos_demo_cargados");

  const servicios = crearServicios({ repos: crearRepos(db) });
  const app = crearApp({ servicios, config, log, verificarDb: () => db.query("SELECT 1") });
  const servidor = app.listen(config.puerto, () => log.info("servidor_iniciado", { puerto: config.puerto, entorno: config.entorno }));

  // Cierre ordenado: deja de aceptar conexiones, termina las activas y cierra la base
  const apagar = (senal) => {
    log.info("apagando", { senal });
    servidor.close(async () => {
      await db.cerrar().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => apagar("SIGTERM"));
  process.on("SIGINT", () => apagar("SIGINT"));
}

main().catch((err) => {
  console.error(`No se pudo iniciar: ${err.message}`);
  process.exit(1);
});
