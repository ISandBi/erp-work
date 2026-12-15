const path = require("node:path");

function entero(env, nombre, porDefecto) {
  const valor = env[nombre];
  if (valor === undefined || valor === "") return porDefecto;
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${nombre} debe ser un entero positivo`);
  return n;
}

function booleano(env, nombre, porDefecto) {
  const valor = env[nombre];
  if (valor === undefined || valor === "") return porDefecto;
  if (valor !== "true" && valor !== "false") throw new Error(`${nombre} debe ser "true" o "false"`);
  return valor === "true";
}

// Lee la configuración desde variables de entorno y la valida al arrancar
function leerConfig(env = process.env) {
  return {
    entorno: env.NODE_ENV ?? "development",
    puerto: entero(env, "PORT", 3000),
    databaseUrl: env.DATABASE_URL || null,
    migrarAlArrancar: booleano(env, "MIGRAR_AL_ARRANCAR", true),
    sembrarDemo: booleano(env, "SEMBRAR_DEMO", false),
    limitePeticiones: entero(env, "LIMITE_PETICIONES", 300),
    confiarEnProxy: booleano(env, "CONFIAR_EN_PROXY", false),
    forzarHttps: booleano(env, "FORZAR_HTTPS", false),
    carpetaFrontend: env.FRONTEND_DIST || path.join(__dirname, "..", "..", "frontend", "dist"),
  };
}

module.exports = { leerConfig };
