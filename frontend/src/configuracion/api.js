// frontend/src/configuracion/api.js
//
// Punto único de configuración para la URL base del backend.
// IMPORTANTE: este valor SIEMPRE incluye el sufijo /api.
// Todos los servicios deben hacer fetch(`${API_URL}/lo-que-sea`)
// directo, sin volver a anteponer "/api".

export const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3000/api";