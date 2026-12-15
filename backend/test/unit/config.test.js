const { test } = require("node:test");
const assert = require("node:assert/strict");
const { leerConfig } = require("../../src/config");

test("usa valores por defecto razonables", () => {
  const c = leerConfig({});
  assert.equal(c.puerto, 3000);
  assert.equal(c.migrarAlArrancar, true);
  assert.equal(c.sembrarDemo, false);
  assert.equal(c.confiarEnProxy, false);
  assert.equal(c.databaseUrl, null);
});

test("lee los valores del entorno", () => {
  const c = leerConfig({ PORT: "8080", DATABASE_URL: "postgres://x", SEMBRAR_DEMO: "true", LIMITE_PETICIONES: "10" });
  assert.deepEqual([c.puerto, c.databaseUrl, c.sembrarDemo, c.limitePeticiones], [8080, "postgres://x", true, 10]);
});

test("rechaza valores inválidos en lugar de ignorarlos", () => {
  assert.throws(() => leerConfig({ PORT: "abc" }), /PORT/);
  assert.throws(() => leerConfig({ PORT: "-1" }), /PORT/);
  assert.throws(() => leerConfig({ SEMBRAR_DEMO: "si" }), /SEMBRAR_DEMO/);
});
