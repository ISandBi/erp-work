const assert = require("node:assert/strict");
const { traducir } = require("../../src/errores");
const { crearServicios } = require("../../src/servicios");
const { crearReposMemoria } = require("./reposMemoria");

// Verifica que la promesa falle con un error de la aplicación con ese código estable
async function esperarCodigo(promesa, codigo) {
  await assert.rejects(promesa, (err) => {
    const traducido = traducir(err);
    assert.ok(traducido, `error no controlado: ${err.message}`);
    assert.equal(traducido.codigo, codigo, `se esperaba ${codigo} y llegó ${traducido.codigo}: ${traducido.message}`);
    return true;
  });
}

// Servicios sobre repositorios en memoria y con la fecha fija
function crearEntornoServicios({ ahora = "2026-12-11T12:00:00Z" } = {}) {
  const repos = crearReposMemoria();
  const servicios = crearServicios({ repos, reloj: () => new Date(ahora) });
  return { repos, servicios };
}

// Una persona que lidera, una que desarrolla y un cliente
async function sembrarBasico(servicios) {
  const lider = await servicios.organizacion.crearPersona({ nombre: "Luis", rol: "Director", area: "Dirección de proyectos" });
  const dev = await servicios.organizacion.crearPersona({ nombre: "Diego", rol: "Dev", area: "Desarrollo" });
  const cliente = await servicios.organizacion.crearCliente({ nombre: "Acme", contacto: "a@acme.com" });
  return { lider, dev, cliente };
}

const proyectoBase = (base, extra = {}) => ({
  nombre: "Portal",
  clienteId: base.cliente.id,
  responsableId: base.lider.id,
  equipo: [base.dev.id],
  inicio: "2026-11-01",
  fechaCompromiso: "2026-12-31",
  presupuesto: 1000,
  ...extra,
});

module.exports = { esperarCodigo, crearEntornoServicios, sembrarBasico, proyectoBase };
