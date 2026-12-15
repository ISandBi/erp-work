function crearServicioReportes({ proyectos, tickets }) {
  return {
    async resumen() {
      const [lista, porArea] = await Promise.all([proyectos.listar(), tickets.resumenPorArea()]);
      const activos = lista.filter((p) => p.estado === "planeacion" || p.estado === "en_curso");
      const avancePromedio = activos.length
        ? Math.round(activos.reduce((acc, p) => acc + p.avance, 0) / activos.length)
        : 0;
      return {
        proyectosTotal: lista.length,
        proyectosActivos: activos.length,
        enRiesgo: lista.filter((p) => p.salud === "en riesgo").map((p) => p.nombre),
        avancePromedio,
        ticketsAbiertos: porArea.reduce((acc, a) => acc + a.abiertos, 0),
      };
    },
  };
}

module.exports = { crearServicioReportes };
