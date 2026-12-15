const CERROJO_SEED = 727275;

// Carga datos de ejemplo solo si la base está vacía. Es seguro ejecutarla varias veces.
async function sembrar(db) {
  return db.tx(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock($1)", [CERROJO_SEED]);
    const { rows } = await tx.query("SELECT count(*)::int AS total FROM personas");
    if (rows[0].total > 0) return false;

    const personas = [
      ["Ana López", "Director general", "Dirección general"],
      ["Luis Ortega", "Director de proyectos", "Dirección de proyectos"],
      ["Marta Ruiz", "Ejecutiva de ventas", "Ventas"],
      ["Jorge Méndez", "Líder de QA", "QA"],
      ["Sofía Vera", "Diseñadora UI/UX", "UI/UX"],
      ["Diego Ramos", "Desarrollador", "Desarrollo"],
    ];
    const ids = [];
    for (const [nombre, rol, area] of personas) {
      const r = await tx.query("INSERT INTO personas (nombre, rol, area) VALUES ($1, $2, $3) RETURNING id", [nombre, rol, area]);
      ids.push(r.rows[0].id);
    }
    const cliente = await tx.query(
      "INSERT INTO clientes (nombre, contacto) VALUES ('Cliente demo', 'contacto@ejemplo.com') RETURNING id"
    );
    const proyecto = await tx.query(
      `INSERT INTO proyectos (nombre, cliente_id, responsable_id, estado, inicio, fecha_compromiso, presupuesto)
       VALUES ('Proyecto de ejemplo', $1, $2, 'en_curso', '2026-11-01', '2026-12-15', 500000) RETURNING id`,
      [cliente.rows[0].id, ids[1]]
    );
    const proyectoId = proyecto.rows[0].id;
    await tx.query("INSERT INTO proyecto_equipo (proyecto_id, persona_id) SELECT $1::int, unnest($2::int[])", [proyectoId, [ids[3], ids[4], ids[5]]]);
    await tx.query(
      "INSERT INTO avances (proyecto_id, porcentaje, nota, autor_id) VALUES ($1, 20, 'Levantamiento de requisitos', $2)",
      [proyectoId, ids[1]]
    );
    await tx.query(
      "INSERT INTO entregables (proyecto_id, nombre, fecha_limite, estado) VALUES ($1, 'Prototipo', '2026-11-30', 'en_proceso')",
      [proyectoId]
    );
    return true;
  });
}

module.exports = { sembrar };

if (require.main === module) {
  const { crearDb } = require("./pool");
  if (!process.env.DATABASE_URL) {
    console.error("Falta la variable DATABASE_URL");
    process.exit(1);
  }
  const db = crearDb(process.env.DATABASE_URL);
  sembrar(db)
    .then((sembrado) => console.log(sembrado ? "Datos de ejemplo cargados" : "La base ya tiene datos; no se cargó nada"))
    .catch((err) => {
      console.error(`Error al sembrar: ${err.message}`);
      process.exitCode = 1;
    })
    .finally(() => db.cerrar());
}
