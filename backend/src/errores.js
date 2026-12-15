// Errores de la aplicación: llevan su código HTTP y un código estable que el frontend puede usar

class ErrorApp extends Error {
  constructor(estado, codigo, mensaje, detalles) {
    super(mensaje);
    this.name = "ErrorApp";
    this.estado = estado;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

const noEncontrado = (recurso, id) => new ErrorApp(404, "NO_ENCONTRADO", `${recurso} ${id} no existe`);
const validacion = (mensaje, detalles) => new ErrorApp(422, "VALIDACION", mensaje, detalles);
const conflicto = (mensaje) => new ErrorApp(409, "CONFLICTO", mensaje);
const reglaNegocio = (mensaje) => new ErrorApp(409, "REGLA_DE_NEGOCIO", mensaje);
const noDisponible = (mensaje) => new ErrorApp(503, "NO_DISPONIBLE", mensaje);

// Errores de PostgreSQL que son culpa del dato recibido, identificados por su código SQLSTATE
function desdePostgres(err) {
  switch (err?.code) {
    case "23505":
      return conflicto("Ya existe un registro con esos datos");
    case "23503":
      return conflicto("El registro depende de otro que no existe o está siendo usado");
    case "23514":
    case "22P02":
    case "22003":
    case "22007":
      return validacion("Los datos no cumplen las restricciones del sistema");
    default:
      return null;
  }
}

// Convierte cualquier error conocido en ErrorApp. Devuelve null si es un error inesperado.
function traducir(err) {
  if (err instanceof ErrorApp) return err;
  if (err?.name === "ZodError" && Array.isArray(err.issues)) {
    const detalles = err.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
    const mensaje = detalles.map((d) => (d.campo ? `${d.campo}: ${d.mensaje}` : d.mensaje)).join("; ");
    return validacion(mensaje || "Datos no válidos", detalles);
  }
  if (err?.type === "entity.parse.failed") {
    return new ErrorApp(400, "JSON_INVALIDO", "El cuerpo de la petición no es JSON válido");
  }
  if (err?.type === "entity.too.large") {
    return new ErrorApp(413, "CUERPO_MUY_GRANDE", "El cuerpo de la petición es demasiado grande");
  }
  return desdePostgres(err);
}

module.exports = { ErrorApp, noEncontrado, validacion, conflicto, reglaNegocio, noDisponible, traducir };
