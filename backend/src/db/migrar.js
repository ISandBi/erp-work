const fs = require("node:fs");
const path = require("node:path");

const CARPETA_MIGRACIONES = path.join(__dirname, "..", "..", "migraciones");
// Número arbitrario para que dos instancias no migren al mismo tiempo
const CERROJO_MIGRACIONES = 727274;

// Aplica en orden los archivos .sql que todavía no están registrados en schema_migrations.
// Devuelve los nombres de las migraciones aplicadas en esta ejecución.
async function migrar(db, carpeta = CARPETA_MIGRACIONES) {
  await db.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       version  TEXT PRIMARY KEY,
       aplicada TIMESTAMPTZ NOT NULL DEFAULT now()
     )`
  );
  const archivos = fs.readdirSync(carpeta).filter((f) => f.endsWith(".sql")).sort();
  const aplicadas = [];
  for (const archivo of archivos) {
    await db.tx(async (tx) => {
      await tx.query("SELECT pg_advisory_xact_lock($1)", [CERROJO_MIGRACIONES]);
      const { rows } = await tx.query("SELECT 1 FROM schema_migrations WHERE version = $1", [archivo]);
      if (rows.length > 0) return;
      await tx.query(fs.readFileSync(path.join(carpeta, archivo), "utf8"));
      await tx.query("INSERT INTO schema_migrations (version) VALUES ($1)", [archivo]);
      aplicadas.push(archivo);
    });
  }
  return aplicadas;
}

module.exports = { migrar };

if (require.main === module) {
  const { crearDb } = require("./pool");
  if (!process.env.DATABASE_URL) {
    console.error("Falta la variable DATABASE_URL");
    process.exit(1);
  }
  const db = crearDb(process.env.DATABASE_URL);
  migrar(db)
    .then((aplicadas) => console.log(aplicadas.length ? `Migraciones aplicadas: ${aplicadas.join(", ")}` : "No hay migraciones pendientes"))
    .catch((err) => {
      console.error(`Error al migrar: ${err.message}`);
      process.exitCode = 1;
    })
    .finally(() => db.cerrar());
}
