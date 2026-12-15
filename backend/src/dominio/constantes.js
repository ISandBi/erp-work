// Catálogos y reglas de transición del dominio. Es la única fuente de verdad:
// los esquemas de validación, los servicios y la base de datos deben coincidir con estos valores.

const AREAS = ["Dirección general", "Dirección de proyectos", "Ventas", "Desarrollo", "QA", "Testing", "UI/UX"];

const AREAS_TICKET = ["QA", "Testing", "UI/UX", "Desarrollo"];
const TIPOS_TICKET = ["bug", "mejora", "tarea"];
const PRIORIDADES_TICKET = ["baja", "media", "alta", "critica"];
const ESTADOS_TICKET = ["abierto", "en_proceso", "resuelto", "cerrado"];

// Un ticket solo avanza por estos caminos. "cerrado" es definitivo; un ticket resuelto aún puede reabrirse.
const TRANSICIONES_TICKET = {
  abierto: ["en_proceso"],
  en_proceso: ["resuelto", "abierto"],
  resuelto: ["cerrado", "en_proceso"],
  cerrado: [],
};

// Estados que cuentan como trabajo pendiente en los tableros
const ESTADOS_TICKET_ACTIVOS = ["abierto", "en_proceso"];

const ESTADOS_PROYECTO = ["planeacion", "en_curso", "en_pausa", "entregado", "cancelado"];

const TRANSICIONES_PROYECTO = {
  planeacion: ["en_curso", "cancelado"],
  en_curso: ["en_pausa", "entregado", "cancelado"],
  en_pausa: ["en_curso", "cancelado"],
  entregado: [],
  cancelado: [],
};

// Estados en los que todavía se puede registrar avance
const ESTADOS_PROYECTO_CON_AVANCE = ["planeacion", "en_curso"];
// Estados en los que el proyecto ya no admite cambios en entregables ni documentos
const ESTADOS_PROYECTO_CERRADOS = ["entregado", "cancelado"];

const ESTADOS_ENTREGABLE = ["pendiente", "en_proceso", "entregado"];

module.exports = {
  AREAS,
  AREAS_TICKET,
  TIPOS_TICKET,
  PRIORIDADES_TICKET,
  ESTADOS_TICKET,
  TRANSICIONES_TICKET,
  ESTADOS_TICKET_ACTIVOS,
  ESTADOS_PROYECTO,
  TRANSICIONES_PROYECTO,
  ESTADOS_PROYECTO_CON_AVANCE,
  ESTADOS_PROYECTO_CERRADOS,
  ESTADOS_ENTREGABLE,
};
