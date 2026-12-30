// El token se envía en una cabecera separada. Las operaciones de lectura
// conservan su URL y los POST de revisión siguen la redirección al detalle.
let csrf = '';

export function ruta(accion, parametros = {}) {
  return 'api.php?' + new URLSearchParams({ r: accion, ...parametros });
}

export async function api(accion, parametros = {}, datos) {
  const opciones =
    datos === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
          body: JSON.stringify(datos),
        };
  const respuesta = await fetch(ruta(accion, parametros), opciones);
  const contenido = await respuesta.json();
  if (!respuesta.ok) {
    if (respuesta.status === 401 && accion !== 'entrar') window.location.reload();
    throw new Error(contenido.error || 'No se pudo procesar la solicitud.');
  }
  if (contenido.csrf) csrf = contenido.csrf;
  return contenido;
}

export function claveEnvio() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('');
}
