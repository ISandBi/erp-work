const { test } = require("node:test");
const assert = require("node:assert/strict");
const { crearEntornoServicios, esperarCodigo, sembrarBasico, proyectoBase } = require("../ayudas/comunes");

async function preparar(opciones) {
  const entorno = crearEntornoServicios(opciones);
  const base = await sembrarBasico(entorno.servicios);
  return { ...entorno, base, proyectos: entorno.servicios.proyectos };
}

test("crea un proyecto en planeación, sin duplicados en el equipo", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base, { equipo: [base.dev.id, base.dev.id, base.lider.id] }));
  assert.equal(p.estado, "planeacion");
  assert.deepEqual(p.equipo, [base.lider.id, base.dev.id].sort((a, b) => a - b));
  assert.deepEqual(p.siguientesEstados, ["en_curso", "cancelado"]);
});

test("no crea proyectos con cliente o personas inexistentes", async () => {
  const { proyectos, base } = await preparar();
  await esperarCodigo(proyectos.crear(proyectoBase(base, { clienteId: 999 })), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.crear(proyectoBase(base, { responsableId: 999 })), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.crear(proyectoBase(base, { equipo: [base.dev.id, 998] })), "NO_ENCONTRADO");
  assert.equal((await proyectos.listar()).length, 0);
});

test("valida fechas y presupuesto", async () => {
  const { proyectos, base } = await preparar();
  await esperarCodigo(proyectos.crear(proyectoBase(base, { inicio: "2026-12-01", fechaCompromiso: "2026-11-01" })), "VALIDACION");
  await esperarCodigo(proyectos.crear(proyectoBase(base, { presupuesto: -5 })), "VALIDACION");
  await esperarCodigo(proyectos.crear(proyectoBase(base, { inicio: "2026-02-31" })), "VALIDACION");
});

// INC-001: el avance debe estar entre 0 y 100
test("rechaza un avance fuera de rango y no lo guarda", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await esperarCodigo(proyectos.registrarAvance(p.id, { porcentaje: 150, autorId: base.lider.id }), "VALIDACION");
  await esperarCodigo(proyectos.registrarAvance(p.id, { porcentaje: -1, autorId: base.lider.id }), "VALIDACION");
  await esperarCodigo(proyectos.registrarAvance(p.id, { porcentaje: 12.5, autorId: base.lider.id }), "VALIDACION");
  assert.equal((await proyectos.obtener(p.id)).avances.length, 0);
});

test("el primer avance saca al proyecto de planeación y actualiza el avance", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  const despues = await proyectos.registrarAvance(p.id, { porcentaje: 40, nota: "Arranque", autorId: base.lider.id });
  assert.equal(despues.estado, "en_curso");
  assert.equal(despues.avance, 40);
});

test("no registra avances de una persona inexistente ni en proyectos cerrados", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await esperarCodigo(proyectos.registrarAvance(p.id, { porcentaje: 10, autorId: 999 }), "NO_ENCONTRADO");
  await proyectos.cambiarEstado(p.id, { estado: "cancelado" });
  await esperarCodigo(proyectos.registrarAvance(p.id, { porcentaje: 10, autorId: base.lider.id }), "REGLA_DE_NEGOCIO");
});

test("un proyecto inexistente responde no encontrado en todas las operaciones", async () => {
  const { proyectos, base } = await preparar();
  await esperarCodigo(proyectos.obtener(99), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.cambiarEstado(99, { estado: "en_curso" }), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.registrarAvance(99, { porcentaje: 1, autorId: base.lider.id }), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.agregarEntregable(99, { nombre: "X" }), "NO_ENCONTRADO");
  await esperarCodigo(proyectos.agregarDocumento(99, { nombre: "X", url: "https://x.com" }), "NO_ENCONTRADO");
});

test("solo permite las transiciones de estado definidas", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await esperarCodigo(proyectos.cambiarEstado(p.id, { estado: "entregado" }), "REGLA_DE_NEGOCIO");
  await esperarCodigo(proyectos.cambiarEstado(p.id, { estado: "planeacion" }), "REGLA_DE_NEGOCIO");
  await esperarCodigo(proyectos.cambiarEstado(p.id, { estado: "inventado" }), "VALIDACION");
  const enCurso = await proyectos.cambiarEstado(p.id, { estado: "en_curso" });
  assert.deepEqual(enCurso.siguientesEstados, ["en_pausa", "entregado", "cancelado"]);
});

test("no se entrega un proyecto con entregables pendientes ni con avance menor a 100", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await proyectos.cambiarEstado(p.id, { estado: "en_curso" });
  const conEntregable = await proyectos.agregarEntregable(p.id, { nombre: "Prototipo", fechaLimite: "" });
  assert.equal(conEntregable.entregables[0].fechaLimite, null);
  await esperarCodigo(proyectos.cambiarEstado(p.id, { estado: "entregado" }), "REGLA_DE_NEGOCIO");

  await proyectos.cambiarEstadoEntregable(p.id, conEntregable.entregables[0].id, { estado: "entregado" });
  await esperarCodigo(proyectos.cambiarEstado(p.id, { estado: "entregado" }), "REGLA_DE_NEGOCIO");

  await proyectos.registrarAvance(p.id, { porcentaje: 100, autorId: base.lider.id });
  const entregado = await proyectos.cambiarEstado(p.id, { estado: "entregado" });
  assert.equal(entregado.estado, "entregado");
  assert.equal(entregado.salud, "cerrado");
});

test("un proyecto cerrado no admite entregables ni documentos nuevos", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await proyectos.cambiarEstado(p.id, { estado: "cancelado" });
  await esperarCodigo(proyectos.agregarEntregable(p.id, { nombre: "X" }), "REGLA_DE_NEGOCIO");
  await esperarCodigo(proyectos.agregarDocumento(p.id, { nombre: "X", url: "https://x.com" }), "REGLA_DE_NEGOCIO");
});

test("cambiar un entregable que no existe en el proyecto responde no encontrado", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await esperarCodigo(proyectos.cambiarEstadoEntregable(p.id, 777, { estado: "entregado" }), "NO_ENCONTRADO");
});

test("solo acepta enlaces http o https en los documentos", async () => {
  const { proyectos, base } = await preparar();
  const p = await proyectos.crear(proyectoBase(base));
  await esperarCodigo(proyectos.agregarDocumento(p.id, { nombre: "X", url: "javascript:alert(1)" }), "VALIDACION");
  await esperarCodigo(proyectos.agregarDocumento(p.id, { nombre: "X", url: "no es un enlace" }), "VALIDACION");
  const ok = await proyectos.agregarDocumento(p.id, { nombre: "Repo", url: "https://github.com/ISandBi/erp-work" });
  assert.equal(ok.documentos.length, 1);
});

test("la salud usa la fecha del reloj: en riesgo si venció y no está al 100%", async () => {
  const { proyectos, base } = await preparar({ ahora: "2027-01-15T12:00:00Z" });
  const p = await proyectos.crear(proyectoBase(base, { fechaCompromiso: "2026-12-31" }));
  assert.equal((await proyectos.obtener(p.id)).salud, "en riesgo");
  await proyectos.registrarAvance(p.id, { porcentaje: 100, autorId: base.lider.id });
  assert.equal((await proyectos.obtener(p.id)).salud, "en tiempo");
});

test("un proyecto con fecha futura está en tiempo y uno sin fecha también", async () => {
  const { proyectos, base } = await preparar();
  const futuro = await proyectos.crear(proyectoBase(base));
  const sinFecha = await proyectos.crear(proyectoBase(base, { nombre: "Sin fecha", inicio: undefined, fechaCompromiso: undefined }));
  assert.equal(futuro.salud, "en tiempo");
  assert.equal(sinFecha.salud, "en tiempo");
});

test("listar filtra por estado y rechaza estados que no existen", async () => {
  const { proyectos, base } = await preparar();
  const a = await proyectos.crear(proyectoBase(base));
  await proyectos.crear(proyectoBase(base, { nombre: "B" }));
  await proyectos.cambiarEstado(a.id, { estado: "en_curso" });
  assert.equal((await proyectos.listar({ estado: "en_curso" })).length, 1);
  assert.equal((await proyectos.listar({ estado: "" })).length, 2);
  await esperarCodigo(proyectos.listar({ estado: "volando" }), "VALIDACION");
});
