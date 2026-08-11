
import { API_URL as BASE_URL } from "../configuracion/api";

// ── Obtiene todas las rutas ──────────────────────
export async function obtenerRutas() {
  const respuesta = await fetch(`${BASE_URL}/rutas`);

  if (!respuesta.ok) {
    throw new Error("Error al obtener rutas del backend");
  }

  return respuesta.json();
}

// ── Obtiene paradas de una ruta específica ───────
export async function obtenerParadasDeRuta(rutaId) {
  const respuesta = await fetch(`${BASE_URL}/rutas/${rutaId}/paradas`);

  if (!respuesta.ok) {
    throw new Error(`Error al obtener paradas de la ruta ${rutaId}`);
  }

  return respuesta.json();
}

// ── Obtiene todas las paradas ────────────────────
export async function obtenerTodasLasParadas() {
  const respuesta = await fetch(`${BASE_URL}/paradas`);

  if (!respuesta.ok) {
    throw new Error("Error al obtener paradas del backend");
  }

  return respuesta.json();
}

// ── Obtiene posición actual de las unidades (GPS) ─
export async function obtenerUnidades() {
  const respuesta = await fetch(`${BASE_URL}/unidades`);

  if (!respuesta.ok) {
    throw new Error("Error al obtener unidades del backend");
  }

  return respuesta.json();
}

// ── Obtiene siguiente parada + ETA de una unidad ──
// El backend es la fuente de verdad: entrega ultima_parada_alcanzada,
// siguiente_parada, distancia y tiempo_estimado_minutos ya calculados.
// El frontend NO debe recalcular nada de esto.
export async function obtenerEstimacionUnidad(unidadId) {
  const respuesta = await fetch(`${BASE_URL}/unidades/${unidadId}/estimacion`);

  if (!respuesta.ok) {
    throw new Error(`Error al obtener la estimación de la unidad ${unidadId}`);
  }

  return respuesta.json();
}