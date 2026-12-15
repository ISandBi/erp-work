const { test } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoServicios, esperarCodigo } = require("../ayudas/comunes");

const datos = (extra = {}) => ({ titulo: "El botón no responde", area: "UI/UX", ...extra });

test("crea un ticket abierto con valores por defecto y autor anónimo", async () => {
  const { servicios } = crearEntornoServicios();
  const t = await servicios.tickets.crear(datos({ reportadoPor: "" }));
  assert.equal(t.estado, "abierto");
  assert.equal(t.tipo, "bug");
  assert.equal(t.prioridad, "media");
  assert.equal(t.reportadoPor, "Anónimo");
  assert.deepEqual(t.siguientesEstados, ["en_proceso"]);
  assert.equal(t.historial.length, 1);
});

test("rechaza áreas fuera de las que reciben incidencias y títulos vacíos", async () => {
  const { servicios } = crearEntornoServicios();
  await esperarCodigo(servicios.tickets.crear(datos({ area: "Ventas" })), "VALIDACION");
  await esperarCodigo(servicios.tickets.crear(datos({ titulo: " " })), "VALIDACION");
  await esperarCodigo(servicios.tickets.crear(datos({ prioridad: "urgentísima" })), "VALIDACION");
});

test("un ticket no puede cerrarse sin pasar por resuelto", async () => {
  const { servicios } = crearEntornoServicios();
  const t = await servicios.tickets.crear(datos());
  await esperarCodigo(servicios.tickets.cambiarEstado(t.id, { estado: "cerrado" }), "REGLA_DE_NEGOCIO");
  await esperarCodigo(servicios.tickets.cambiarEstado(t.id, { estado: "resuelto" }), "REGLA_DE_NEGOCIO");
  assert.equal((await servicios.tickets.obtener(t.id)).estado, "abierto");
});

test("el flujo completo deja cada cambio en el historial", async () => {
  const { servicios } = crearEntornoServicios();
  const t = await servicios.tickets.crear(datos());
  await servicios.tickets.cambiarEstado(t.id, { estado: "en_proceso", comentario: "Lo tomo yo" });
  await servicios.tickets.cambiarEstado(t.id, { estado: "resuelto", comentario: "Corregido" });
  const cerrado = await servicios.tickets.cambiarEstado(t.id, { estado: "cerrado" });
  assert.deepEqual(cerrado.historial.map((h) => h.estado), ["abierto", "en_proceso", "resuelto", "cerrado"]);
  assert.equal(cerrado.historial[1].comentario, "Lo tomo yo");
  assert.deepEqual(cerrado.siguientesEstados, []);
});

test("un ticket cerrado es definitivo y uno resuelto puede reabrirse", async () => {
  const { servicios } = crearEntornoServicios();
  const t = await servicios.tickets.crear(datos());
  await servicios.tickets.cambiarEstado(t.id, { estado: "en_proceso" });
  await servicios.tickets.cambiarEstado(t.id, { estado: "resuelto" });
  const reabierto = await servicios.tickets.cambiarEstado(t.id, { estado: "en_proceso", comentario: "Reapareció" });
  assert.equal(reabierto.estado, "en_proceso");
  await servicios.tickets.cambiarEstado(t.id, { estado: "resuelto" });
  await servicios.tickets.cambiarEstado(t.id, { estado: "cerrado" });
  await esperarCodigo(servicios.tickets.cambiarEstado(t.id, { estado: "abierto" }), "REGLA_DE_NEGOCIO");
});

test("pedir el mismo estado en que ya está es un conflicto", async () => {
  const { servicios } = crearEntornoServicios();
  const t = await servicios.tickets.crear(datos());
  await esperarCodigo(servicios.tickets.cambiarEstado(t.id, { estado: "abierto" }), "REGLA_DE_NEGOCIO");
});

test("tickets inexistentes responden no encontrado", async () => {
  const { servicios } = crearEntornoServicios();
  await esperarCodigo(servicios.tickets.obtener(99), "NO_ENCONTRADO");
  await esperarCodigo(servicios.tickets.cambiarEstado(99, { estado: "en_proceso" }), "NO_ENCONTRADO");
});

test("el resumen cuenta por área solo los tickets abiertos o en proceso", async () => {
  const { servicios } = crearEntornoServicios();
  const a = await servicios.tickets.crear(datos({ area: "QA" }));
  await servicios.tickets.crear(datos({ area: "QA" }));
  await servicios.tickets.crear(datos({ area: "Desarrollo" }));
  await servicios.tickets.cambiarEstado(a.id, { estado: "en_proceso" });
  assert.deepEqual(await servicios.tickets.resumenPorArea(), [
    { area: "QA", abiertos: 2 },
    { area: "Testing", abiertos: 0 },
    { area: "UI/UX", abiertos: 0 },
    { area: "Desarrollo", abiertos: 1 },
  ]);
  await servicios.tickets.cambiarEstado(a.id, { estado: "resuelto" });
  assert.equal((await servicios.tickets.resumenPorArea())[0].abiertos, 1);
});

test("listar filtra por área y estado, ignora filtros vacíos y rechaza valores inválidos", async () => {
  const { servicios } = crearEntornoServicios();
  await servicios.tickets.crear(datos({ area: "QA" }));
  await servicios.tickets.crear(datos({ area: "Testing" }));
  assert.equal((await servicios.tickets.listar({ area: "QA" })).length, 1);
  assert.equal((await servicios.tickets.listar({ area: "", estado: "" })).length, 2);
  await esperarCodigo(servicios.tickets.listar({ area: "Ventas" }), "VALIDACION");
});
