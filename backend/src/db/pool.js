const { Pool } = require("pg");

// Envuelve un pool de pg con la interfaz mínima que usa el resto de la aplicación:
//   db.query(texto, parametros)  -> { rows }
//   db.tx(async (tx) => ...)     -> ejecuta todo en una transacción; revierte si hay error
function crearDb(databaseUrl, { max = 10 } = {}) {
  const pool = new Pool({ connectionString: databaseUrl, max, idleTimeoutMillis: 30000 });

  // Un error en un cliente inactivo no debe tumbar el proceso
  pool.on("error", (err) => {
    process.stderr.write(`${JSON.stringify({ nivel: "error", mensaje: "error en cliente inactivo del pool", detalle: err.message })}\n`);
  });

  return {
    query: (texto, parametros) => pool.query(texto, parametros),
    async tx(fn) {
      const cliente = await pool.connect();
      try {
        await cliente.query("BEGIN");
        const resultado = await fn({ query: (texto, parametros) => cliente.query(texto, parametros) });
        await cliente.query("COMMIT");
        return resultado;
      } catch (err) {
        await cliente.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        cliente.release();
      }
    },
    cerrar: () => pool.end(),
  };
}

module.exports = { crearDb };
