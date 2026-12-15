const { describe, test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { crearApp } = require("../../src/http/app");
const { crearLog } = require("../../src/log");
const { crearEntornoServicios } = require("../ayudas/comunes");

const configBase = (carpeta, extra = {}) => ({
  entorno: "test",
  confiarEnProxy: false,
  forzarHttps: false,
  limitePeticiones: 1000,
  carpetaFrontend: carpeta,
  ...extra,
});

async function levantar({ servicios, config, verificarDb = async () => {} }) {
  const app = crearApp({ servicios, config, log: crearLog({ silencioso: true }), verificarDb });
  const servidor = await new Promise((resolver) => {
    const s = app.listen(0, "127.0.0.1", () => resolver(s));
  });
  return {
    base: `http://127.0.0.1:${servidor.address().port}`,
    cerrar: () =>
      new Promise((resolver) => {
        servidor.closeAllConnections?.();
        servidor.close(resolver);
      }),
  };
}

async function pedir(sitio, metodo, ruta, cuerpo) {
  const crudo = typeof cuerpo === "string";
  const r = await fetch(sitio.base + ruta, {
    method: metodo,
    headers: cuerpo === undefined ? {} : { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : crudo ? cuerpo : JSON.stringify(cuerpo),
  });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {
    // la respuesta no es JSON (por ejemplo, un archivo estático)
  }
  return { estado: r.status, cuerpo: json, texto, cabeceras: r.headers };
}

// Petición con la ruta tal cual, sin que el cliente la normalice (para probar rutas con "..")
function pedirCrudo(sitio, rutaLiteral) {
  const url = new URL(sitio.base);
  return new Promise((resolver, rechazar) => {
    http
      .get({ host: url.hostname, port: url.port, path: rutaLiteral }, (r) => {
        let texto = "";
        r.on("data", (trozo) => (texto += trozo));
        r.on("end", () => resolver({ estado: r.statusCode, texto }));
      })
      .on("error", rechazar);
  });
}

describe("API HTTP", () => {
  let tmp;
  let sitio;
  let entorno;

  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "erp-http-"));
    fs.mkdirSync(path.join(tmp, "publico"));
    fs.writeFileSync(path.join(tmp, "publico", "index.html"), "<h1>ERP</h1>");
    fs.writeFileSync(path.join(tmp, "secreto.txt"), "CONTENIDO-SECRETO");
    entorno = crearEntornoServicios();
    sitio = await levantar({ servicios: entorno.servicios, config: configBase(path.join(tmp, "publico")) });
  });
  after(async () => {
    await sitio.cerrar();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  test("salud responde ok", async () => {
    const r = await pedir(sitio, "GET", "/api/salud");
    assert.equal(r.estado, 200);
    assert.deepEqual(r.cuerpo, { estado: "ok" });
  });

  test("salud/listo responde 503 si la base de datos no contesta", async () => {
    const otro = await levantar({
      servicios: entorno.servicios,
      config: configBase(path.join(tmp, "publico")),
      verificarDb: async () => {
        throw new Error("sin conexión");
      },
    });
    try {
      const r = await pedir(otro, "GET", "/api/salud/listo");
      assert.equal(r.estado, 503);
      assert.equal(r.cuerpo.codigo, "NO_DISPONIBLE");
      assert.ok(!r.texto.includes("sin conexión"));
    } finally {
      await otro.cerrar();
    }
  });

  test("incluye cabeceras de seguridad y no revela el framework", async () => {
    const r = await pedir(sitio, "GET", "/api/salud");
    assert.equal(r.cabeceras.get("x-powered-by"), null);
    assert.equal(r.cabeceras.get("x-content-type-options"), "nosniff");
    assert.match(r.cabeceras.get("content-security-policy"), /default-src 'self'/);
    assert.ok(!r.cabeceras.get("content-security-policy").includes("upgrade-insecure-requests"));
    assert.ok(r.cabeceras.get("x-request-id"));
    assert.equal(r.cabeceras.get("cache-control"), "no-store");
  });

  test("una ruta de la API que no existe responde 404 en JSON", async () => {
    const r = await pedir(sitio, "GET", "/api/no-existe");
    assert.equal(r.estado, 404);
    assert.equal(r.cuerpo.codigo, "RUTA_NO_ENCONTRADA");
  });

  test("rechaza JSON mal formado (400) y cuerpos enormes (413)", async () => {
    const malo = await pedir(sitio, "POST", "/api/personas", "{ no es json");
    assert.equal(malo.estado, 400);
    assert.equal(malo.cuerpo.codigo, "JSON_INVALIDO");
    const grande = await pedir(sitio, "POST", "/api/personas", JSON.stringify({ nombre: "x".repeat(200000), area: "QA" }));
    assert.equal(grande.estado, 413);
  });

  test("personas y clientes: crear (201), validar (422) y detectar duplicados (409)", async () => {
    const creada = await pedir(sitio, "POST", "/api/personas", { nombre: "Ana", area: "QA" });
    assert.equal(creada.estado, 201);
    const invalida = await pedir(sitio, "POST", "/api/personas", { nombre: "Beto", area: "Cocina" });
    assert.equal(invalida.estado, 422);
    assert.equal(invalida.cuerpo.codigo, "VALIDACION");
    assert.equal(invalida.cuerpo.detalles[0].campo, "area");
    assert.equal((await pedir(sitio, "GET", "/api/personas")).cuerpo.length, 1);

    assert.equal((await pedir(sitio, "POST", "/api/clientes", { nombre: "Acme" })).estado, 201);
    assert.equal((await pedir(sitio, "POST", "/api/clientes", { nombre: "ACME" })).estado, 409);
  });

  test("proyectos: flujo completo con las reglas de negocio", async () => {
    const proyecto = await pedir(sitio, "POST", "/api/proyectos", {
      nombre: "Portal",
      clienteId: 1,
      responsableId: 1,
      equipo: [1],
      inicio: "2026-11-01",
      fechaCompromiso: "2027-12-31",
      presupuesto: 1000,
    });
    assert.equal(proyecto.estado, 201);
    const id = proyecto.cuerpo.id;

    const fechasMal = await pedir(sitio, "POST", "/api/proyectos", { nombre: "X", clienteId: 1, responsableId: 1, inicio: "2026-12-01", fechaCompromiso: "2026-11-01" });
    assert.equal(fechasMal.estado, 422);

    assert.equal((await pedir(sitio, "GET", "/api/proyectos/abc")).estado, 422);
    assert.equal((await pedir(sitio, "GET", "/api/proyectos/9999")).estado, 404);

    const fuera = await pedir(sitio, "POST", `/api/proyectos/${id}/avances`, { porcentaje: 150, autorId: 1 });
    assert.equal(fuera.estado, 422);
    assert.equal((await pedir(sitio, "GET", `/api/proyectos/${id}`)).cuerpo.avances.length, 0);

    const avance = await pedir(sitio, "POST", `/api/proyectos/${id}/avances`, { porcentaje: 40, nota: "Arranque", autorId: 1 });
    assert.equal(avance.estado, 201);
    assert.equal(avance.cuerpo.estado, "en_curso");
    assert.equal(avance.cuerpo.avance, 40);

    assert.equal((await pedir(sitio, "POST", `/api/proyectos/${id}/estado`, { estado: "entregado" })).estado, 409);

    const entregable = await pedir(sitio, "POST", `/api/proyectos/${id}/entregables`, { nombre: "Prototipo", fechaLimite: "" });
    assert.equal(entregable.estado, 201);
    const entregableId = entregable.cuerpo.entregables[0].id;
    const cambio = await pedir(sitio, "POST", `/api/proyectos/${id}/entregables/${entregableId}/estado`, { estado: "entregado" });
    assert.equal(cambio.estado, 200);
    assert.equal((await pedir(sitio, "POST", `/api/proyectos/${id}/entregables/999/estado`, { estado: "entregado" })).estado, 404);

    const documentoMalo = await pedir(sitio, "POST", `/api/proyectos/${id}/documentos`, { nombre: "x", url: "javascript:alert(1)" });
    assert.equal(documentoMalo.estado, 422);
    const documento = await pedir(sitio, "POST", `/api/proyectos/${id}/documentos`, { nombre: "Repo", url: "https://github.com/ISandBi/erp-work" });
    assert.equal(documento.estado, 201);

    assert.equal((await pedir(sitio, "GET", "/api/proyectos?estado=volando")).estado, 422);
    assert.equal((await pedir(sitio, "GET", "/api/proyectos?estado=en_curso")).cuerpo.length, 1);
  });

  test("tickets: las transiciones inválidas responden 409 y el resumen cuenta por área", async () => {
    const ticket = await pedir(sitio, "POST", "/api/tickets", { titulo: "El botón no responde", area: "UI/UX" });
    assert.equal(ticket.estado, 201);
    const id = ticket.cuerpo.id;
    assert.equal((await pedir(sitio, "POST", `/api/tickets/${id}/estado`, { estado: "cerrado" })).estado, 409);
    const enProceso = await pedir(sitio, "POST", `/api/tickets/${id}/estado`, { estado: "en_proceso", comentario: "Lo tomo" });
    assert.equal(enProceso.estado, 200);
    assert.deepEqual(enProceso.cuerpo.siguientesEstados, ["resuelto", "abierto"]);
    assert.equal((await pedir(sitio, "GET", "/api/tickets?area=Ventas")).estado, 422);
    const resumen = await pedir(sitio, "GET", "/api/tickets/resumen");
    assert.deepEqual(resumen.cuerpo.find((a) => a.area === "UI/UX"), { area: "UI/UX", abiertos: 1 });
    assert.equal((await pedir(sitio, "GET", "/api/tickets/9999")).estado, 404);
  });

  test("el resumen general responde con los indicadores", async () => {
    const r = await pedir(sitio, "GET", "/api/resumen");
    assert.equal(r.estado, 200);
    assert.deepEqual(Object.keys(r.cuerpo).sort(), ["avancePromedio", "enRiesgo", "proyectosActivos", "proyectosTotal", "ticketsAbiertos"]);
  });

  test("un error inesperado responde 500 genérico, con identificador y sin filtrar detalles", async () => {
    const servicios = { ...entorno.servicios, reportes: { resumen: async () => { throw new Error("password=12345 en la consulta SELECT"); } } };
    const otro = await levantar({ servicios, config: configBase(path.join(tmp, "publico")) });
    try {
      const r = await pedir(otro, "GET", "/api/resumen");
      assert.equal(r.estado, 500);
      assert.equal(r.cuerpo.codigo, "ERROR_INTERNO");
      assert.ok(r.cuerpo.id);
      assert.ok(!r.texto.includes("password"));
      assert.ok(!r.texto.includes("SELECT"));
      assert.ok(!r.texto.includes("at "));
    } finally {
      await otro.cerrar();
    }
  });

  test("limita las peticiones por minuto en /api", async () => {
    const otro = await levantar({ servicios: entorno.servicios, config: configBase(path.join(tmp, "publico"), { limitePeticiones: 2 }) });
    try {
      assert.equal((await pedir(otro, "GET", "/api/salud")).estado, 200);
      assert.equal((await pedir(otro, "GET", "/api/salud")).estado, 200);
      const tercera = await pedir(otro, "GET", "/api/salud");
      assert.equal(tercera.estado, 429);
      assert.equal(tercera.cuerpo.codigo, "LIMITE_EXCEDIDO");
    } finally {
      await otro.cerrar();
    }
  });

  test("sirve el frontend compilado", async () => {
    const r = await pedir(sitio, "GET", "/");
    assert.equal(r.estado, 200);
    assert.match(r.texto, /<h1>ERP<\/h1>/);
    assert.equal(r.cabeceras.get("cache-control"), "no-cache");
  });

  test("no permite leer archivos fuera de la carpeta del frontend", async () => {
    for (const ruta of ["/../secreto.txt", "/%2e%2e/secreto.txt", "/..%2fsecreto.txt", "/....//secreto.txt", "/%2e%2e%2fsecreto.txt"]) {
      const r = await pedirCrudo(sitio, ruta);
      assert.notEqual(r.estado, 200, `la ruta ${ruta} respondió 200`);
      assert.ok(!r.texto.includes("CONTENIDO-SECRETO"), `la ruta ${ruta} filtró el archivo`);
    }
  });

  test("avisa cuando el frontend no está compilado", async () => {
    const vacio = fs.mkdtempSync(path.join(os.tmpdir(), "erp-vacio-"));
    const otro = await levantar({ servicios: entorno.servicios, config: configBase(vacio) });
    try {
      const r = await pedir(otro, "GET", "/");
      assert.equal(r.estado, 404);
      assert.match(r.texto, /npm run build/);
    } finally {
      await otro.cerrar();
      fs.rmSync(vacio, { recursive: true, force: true });
    }
  });
});
