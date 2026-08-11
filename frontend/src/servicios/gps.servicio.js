// frontend/src/servicios/gps.servicio.js
//
// Responsabilidad: comunicarse con los endpoints GPS del backend.
// Nunca calcula posiciones ni ETAs: eso lo hace el backend.

import { API_URL } from '../configuracion/api';

// ── Consultar ubicación de UNA unidad (vista estudiante) ─────────
// Endpoint público: no requiere token.
// Retorna: { unidad, ruta, conexion }
//   conexion.en_linea            → true si GPS fue enviado hace ≤60s
//   conexion.segundos_desde_actualizacion → para mostrar "hace X seg"
export async function consultarUbicacionUnidad(unidadId) {
  const respuesta = await fetch(`${API_URL}/gps/unidades/${unidadId}/ubicacion`);
  if (!respuesta.ok) {
    throw new Error("No se pudo consultar la ubicación de la unidad");
  }
  return respuesta.json();
}

// ── Consultar GPS de TODAS las unidades conocidas ────────────────
// Llama a consultarUbicacionUnidad() por cada ID.
// IDs deben obtenerse primero con obtenerUnidades() de rutas.servicio.js
export async function consultarGpsTodas(idsUnidades) {
  const resultados = await Promise.allSettled(
    idsUnidades.map((id) => consultarUbicacionUnidad(id))
  );

  return resultados
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);
}

// (La funcion actualizarGpsUnidad fue retirada en la Fase 6:
// la app movil del chofer es la UNICA fuente de GPS de una
// unidad. La web supervisa; no transmite posiciones.)
