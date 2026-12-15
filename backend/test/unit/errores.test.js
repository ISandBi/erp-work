const { test } = require("node:test");
const assert = require("node:assert/strict");
const { z } = require("zod");
const { traducir, noEncontrado, ErrorApp } = require("../../src/errores");

test("un ErrorApp se devuelve tal cual", () => {
  const e = noEncontrado("El proyecto", 7);
  assert.equal(traducir(e), e);
  assert.equal(e.estado, 404);
  assert.equal(e.message, "El proyecto 7 no existe");
});

test("un error de Zod se convierte en 422 con el detalle por campo", () => {
  const resultado = z.object({ edad: z.number().max(10, "Demasiado") }).safeParse({ edad: 50 });
  const e = traducir(resultado.error);
  assert.equal(e.estado, 422);
  assert.equal(e.codigo, "VALIDACION");
  assert.deepEqual(e.detalles, [{ campo: "edad", mensaje: "Demasiado" }]);
  assert.equal(e.message, "edad: Demasiado");
});

test("los errores de PostgreSQL por dato inválido se traducen según su SQLSTATE", () => {
  assert.equal(traducir({ code: "23505" }).estado, 409);
  assert.equal(traducir({ code: "23503" }).estado, 409);
  assert.equal(traducir({ code: "23514" }).estado, 422);
});

test("los errores del lector de JSON se traducen a 400 y 413", () => {
  assert.equal(traducir({ type: "entity.parse.failed" }).estado, 400);
  assert.equal(traducir({ type: "entity.too.large" }).estado, 413);
});

test("un error inesperado no se traduce, para que se trate como 500", () => {
  assert.equal(traducir(new Error("boom")), null);
  assert.equal(traducir({ code: "XX000" }), null);
  assert.ok(new ErrorApp(400, "X", "m") instanceof Error);
});
