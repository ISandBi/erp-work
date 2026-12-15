// Registro en formato JSON, una línea por evento, fácil de filtrar y de enviar a un agregador
function crearLog({ silencioso = false, salida = process.stdout, errores = process.stderr } = {}) {
  const emitir = (nivel, mensaje, campos) => {
    if (silencioso) return;
    const linea = JSON.stringify({ hora: new Date().toISOString(), nivel, mensaje, ...campos });
    (nivel === "error" ? errores : salida).write(`${linea}\n`);
  };
  return {
    info: (mensaje, campos) => emitir("info", mensaje, campos),
    warn: (mensaje, campos) => emitir("warn", mensaje, campos),
    error: (mensaje, campos) => emitir("error", mensaje, campos),
  };
}

module.exports = { crearLog };
