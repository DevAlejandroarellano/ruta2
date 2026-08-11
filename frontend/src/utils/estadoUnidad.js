// frontend/src/utils/estadoUnidad.js
//
// El backend puede devolver el estado de una unidad con distintas
// redacciones ("en_servicio", "en ruta", "fuera de servicio"...).
// Esta función solo interpreta el texto para decidir cómo se presenta
// en la interfaz; no cambia ni recalcula datos del backend.

const PATRONES = [
  { clave: "mantenimiento", coincide: /mantenimiento/ },
  { clave: "fuera_servicio", coincide: /fuera/ },
  { clave: "en_servicio", coincide: /servicio|ruta|activo|circulando/ },
];

export function normalizarEstadoUnidad(estado) {
  const texto = (estado || "").toLowerCase().trim();

  const patron = PATRONES.find((p) => p.coincide.test(texto));

  return patron ? patron.clave : "desconocido";
}
