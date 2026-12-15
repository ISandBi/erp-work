const { z } = require("zod");
const c = require("../dominio/constantes");

// Mensajes de error en español para los casos genéricos de Zod
z.setErrorMap((issue, ctx) => {
  if (issue.code === "invalid_type") {
    if (issue.received === "undefined") return { message: "Campo obligatorio" };
    return { message: "Tipo de dato no válido" };
  }
  if (issue.code === "invalid_enum_value") {
    return { message: `Valor no permitido. Opciones: ${issue.options.join(", ")}` };
  }
  return { message: ctx.defaultError };
});

const vacioAUndefined = (v) => (v === "" || v === null ? undefined : v);

const texto = (etiqueta, max) =>
  z
    .string({ required_error: `${etiqueta} es obligatorio`, invalid_type_error: `${etiqueta} debe ser texto` })
    .trim()
    .min(1, `${etiqueta} es obligatorio`)
    .max(max, `${etiqueta} no puede pasar de ${max} caracteres`);

const textoOpcional = (etiqueta, max) =>
  z.preprocess(
    (v) => (v === null ? undefined : v),
    z
      .string({ invalid_type_error: `${etiqueta} debe ser texto` })
      .trim()
      .max(max, `${etiqueta} no puede pasar de ${max} caracteres`)
      .default("")
  );

function esFechaReal(valor) {
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

const fechaOpcional = (etiqueta) =>
  z.preprocess(
    vacioAUndefined,
    z
      .string({ invalid_type_error: `${etiqueta} debe ser texto` })
      .regex(/^\d{4}-\d{2}-\d{2}$/, `${etiqueta} debe tener el formato AAAA-MM-DD`)
      .refine(esFechaReal, `${etiqueta} no es una fecha válida`)
      .optional()
  );

// Los identificadores caben en un INTEGER de PostgreSQL
const idRef = (etiqueta) =>
  z
    .number({ required_error: `${etiqueta} es obligatorio`, invalid_type_error: `${etiqueta} no es válido` })
    .int(`${etiqueta} no es válido`)
    .positive(`${etiqueta} no es válido`)
    .max(2147483647, `${etiqueta} no es válido`);

function esUrlHttp(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const personaNueva = z.object({
  nombre: texto("El nombre", 120),
  rol: textoOpcional("El rol", 120),
  area: z.enum(c.AREAS),
});

const clienteNuevo = z.object({
  nombre: texto("El nombre del cliente", 160),
  contacto: textoOpcional("El contacto", 200),
});

const proyectoNuevo = z
  .object({
    nombre: texto("El nombre del proyecto", 160),
    clienteId: idRef("El cliente"),
    responsableId: idRef("El responsable"),
    equipo: z.array(idRef("El integrante")).max(50, "El equipo no puede pasar de 50 personas").default([]),
    inicio: fechaOpcional("El inicio"),
    fechaCompromiso: fechaOpcional("La fecha compromiso"),
    presupuesto: z
      .number({ invalid_type_error: "El presupuesto debe ser un número" })
      .min(0, "El presupuesto no puede ser negativo")
      .max(999999999999, "El presupuesto es demasiado grande")
      .default(0),
  })
  .superRefine((datos, ctx) => {
    if (datos.inicio && datos.fechaCompromiso && datos.fechaCompromiso < datos.inicio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fechaCompromiso"],
        message: "La fecha compromiso no puede ser anterior al inicio",
      });
    }
  });

const cambioEstadoProyecto = z.object({ estado: z.enum(c.ESTADOS_PROYECTO) });

const avanceNuevo = z.object({
  porcentaje: z
    .number({ required_error: "El avance es obligatorio", invalid_type_error: "El avance debe ser un número" })
    .int("El avance debe ser un número entero")
    .min(0, "El avance no puede ser menor a 0")
    .max(100, "El avance no puede ser mayor a 100"),
  nota: textoOpcional("La nota", 500),
  autorId: idRef("El autor"),
});

const entregableNuevo = z.object({
  nombre: texto("El nombre del entregable", 160),
  fechaLimite: fechaOpcional("La fecha límite"),
});

const cambioEstadoEntregable = z.object({ estado: z.enum(c.ESTADOS_ENTREGABLE) });

const documentoNuevo = z.object({
  nombre: texto("El nombre del documento", 160),
  url: texto("El enlace", 2000).refine(esUrlHttp, "El enlace debe comenzar con http:// o https://"),
});

const ticketNuevo = z.object({
  titulo: texto("El título", 160),
  descripcion: textoOpcional("La descripción", 4000),
  tipo: z.enum(c.TIPOS_TICKET).default("bug"),
  prioridad: z.enum(c.PRIORIDADES_TICKET).default("media"),
  area: z.enum(c.AREAS_TICKET),
  reportadoPor: textoOpcional("El nombre de quien reporta", 120).transform((v) => v || "Anónimo"),
});

const cambioEstadoTicket = z.object({
  estado: z.enum(c.ESTADOS_TICKET),
  comentario: textoOpcional("El comentario", 1000),
});

const filtrosTickets = z.object({
  area: z.preprocess(vacioAUndefined, z.enum(c.AREAS_TICKET).optional()),
  estado: z.preprocess(vacioAUndefined, z.enum(c.ESTADOS_TICKET).optional()),
});

const filtrosProyectos = z.object({
  estado: z.preprocess(vacioAUndefined, z.enum(c.ESTADOS_PROYECTO).optional()),
});

module.exports = {
  personaNueva,
  clienteNuevo,
  proyectoNuevo,
  cambioEstadoProyecto,
  avanceNuevo,
  entregableNuevo,
  cambioEstadoEntregable,
  documentoNuevo,
  ticketNuevo,
  cambioEstadoTicket,
  filtrosTickets,
  filtrosProyectos,
};
