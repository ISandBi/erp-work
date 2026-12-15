const { test } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoServicios, esperarCodigo } = require("../ayudas/comunes");

test("lista las áreas de la consultoría", async () => {
  const { servicios } = crearEntornoServicios();
  const areas = await servicios.organizacion.listarAreas();
  assert.equal(areas.length, 7);
  assert.ok(areas.includes("UI/UX"));
});

test("crea personas y limpia los espacios del nombre", async () => {
  const { servicios } = crearEntornoServicios();
  const p = await servicios.organizacion.crearPersona({ nombre: "  Ana  ", area: "QA" });
  assert.equal(p.nombre, "Ana");
  assert.equal(p.rol, "");
});

test("rechaza áreas que no existen y nombres vacíos", async () => {
  const { servicios } = crearEntornoServicios();
  await esperarCodigo(servicios.organizacion.crearPersona({ nombre: "Ana", area: "Cocina" }), "VALIDACION");
  await esperarCodigo(servicios.organizacion.crearPersona({ nombre: "   ", area: "QA" }), "VALIDACION");
});

test("no permite dos clientes con el mismo nombre", async () => {
  const { servicios } = crearEntornoServicios();
  await servicios.organizacion.crearCliente({ nombre: "Acme" });
  await esperarCodigo(servicios.organizacion.crearCliente({ nombre: "acme" }), "CONFLICTO");
});
