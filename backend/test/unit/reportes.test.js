const { test } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoServicios, sembrarBasico, proyectoBase } = require("../ayudas/comunes");

test("el resumen vacío tiene ceros", async () => {
  const { servicios } = crearEntornoServicios();
  assert.deepEqual(await servicios.reportes.resumen(), {
    proyectosTotal: 0,
    proyectosActivos: 0,
    enRiesgo: [],
    avancePromedio: 0,
    ticketsAbiertos: 0,
  });
});

test("el resumen combina proyectos activos, riesgo, avance promedio y tickets", async () => {
  const { servicios } = crearEntornoServicios({ ahora: "2027-01-15T12:00:00Z" });
  const base = await sembrarBasico(servicios);
  const a = await servicios.proyectos.crear(proyectoBase(base, { nombre: "Atrasado", fechaCompromiso: "2026-12-31" }));
  const b = await servicios.proyectos.crear(proyectoBase(base, { nombre: "Al día", fechaCompromiso: "2027-06-30" }));
  await servicios.proyectos.crear(proyectoBase(base, { nombre: "Sin avance", fechaCompromiso: "2026-12-31" }));
  await servicios.proyectos.registrarAvance(a.id, { porcentaje: 20, autorId: base.lider.id });
  await servicios.proyectos.registrarAvance(b.id, { porcentaje: 60, autorId: base.lider.id });
  await servicios.tickets.crear({ titulo: "X", area: "QA" });

  const r = await servicios.reportes.resumen();
  assert.equal(r.proyectosTotal, 3);
  assert.equal(r.proyectosActivos, 3);
  assert.deepEqual(r.enRiesgo.sort(), ["Atrasado", "Sin avance"]);
  assert.equal(r.avancePromedio, Math.round((20 + 60 + 0) / 3));
  assert.equal(r.ticketsAbiertos, 1);
});
