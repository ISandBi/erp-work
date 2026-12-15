// Cliente de la API del backend
export async function api(metodo, ruta, cuerpo) {
  const respuesta = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  // Si el servidor responde algo que no es JSON (por ejemplo, un error del proxy), no se rompe la lectura
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw new Error(datos?.error ?? `Error ${respuesta.status} del servidor`);
  return datos;
}
