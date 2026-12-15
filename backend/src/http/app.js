const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { traducir } = require("../errores");
const { crearRutas } = require("./rutas");

// Manejador central de errores: los esperados se traducen a su código HTTP;
// los inesperados se registran con su pila y al cliente solo le llega un identificador.
function manejadorErrores(log) {
  return (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const conocido = traducir(err);
    if (conocido) {
      const cuerpo = { error: conocido.message, codigo: conocido.codigo };
      if (conocido.detalles) cuerpo.detalles = conocido.detalles;
      return res.status(conocido.estado).json(cuerpo);
    }
    log.error("error_no_controlado", { id: req.id, mensaje: err?.message, pila: err?.stack });
    return res.status(500).json({ error: "Error interno del servidor", codigo: "ERROR_INTERNO", id: req.id });
  };
}

function crearApp({ servicios, config, log, verificarDb }) {
  const app = express();
  app.disable("x-powered-by");
  if (config.confiarEnProxy) app.set("trust proxy", 1);

  app.use(
    helmet({
      // Sin "upgrade-insecure-requests" ni HSTS salvo que el servicio se publique solo por HTTPS
      hsts: config.forzarHttps,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { "upgrade-insecure-requests": config.forzarHttps ? [] : null },
      },
    })
  );

  // Identificador por petición y línea de registro al terminar
  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.setHeader("X-Request-Id", req.id);
    const inicio = Date.now();
    res.on("finish", () => {
      log.info("peticion", {
        id: req.id,
        metodo: req.method,
        ruta: req.originalUrl.split("?")[0],
        estado: res.statusCode,
        ms: Date.now() - inicio,
      });
    });
    next();
  });

  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60 * 1000,
      limit: config.limitePeticiones,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "Demasiadas peticiones, intenta de nuevo en un minuto", codigo: "LIMITE_EXCEDIDO" },
    })
  );
  app.use("/api", express.json({ limit: "100kb" }));
  app.use("/api", crearRutas({ servicios, verificarDb }));
  app.use("/api", (req, res) => res.status(404).json({ error: "Ruta no encontrada", codigo: "RUTA_NO_ENCONTRADA" }));

  // Frontend compilado. express.static impide salir de la carpeta (no sirve rutas con "..").
  app.use(
    express.static(config.carpetaFrontend, {
      setHeaders(res, archivo) {
        if (archivo.endsWith("index.html")) res.setHeader("Cache-Control", "no-cache");
      },
    })
  );
  app.use((req, res) => {
    const compilado = fs.existsSync(path.join(config.carpetaFrontend, "index.html"));
    res
      .status(404)
      .type("text")
      .send(compilado ? "No encontrado" : "Falta compilar el frontend: ejecuta `npm run build` en la carpeta frontend");
  });

  app.use(manejadorErrores(log));
  return app;
}

module.exports = { crearApp };
