// frontend/src/components/ErrorBanner.jsx
// Muestra mensajes de error críticos en la vista del chofer.
// Nunca usa lenguaje técnico (sin firebase_uid, sin HTTP codes).
//
// Props:
//   tipo      (string)   - 'token' | 'rol' | 'unidad' | 'gps' | 'servidor'
//   mensaje   (string)   - texto libre (override del tipo)
//   onClose   (function) - callback para cerrar el banner (opcional)

const MENSAJES = {
  token:    "Tu sesión venció. Inicia sesión nuevamente.",
  rol:      "Tu cuenta no tiene permisos de chofer.",
  unidad:   "Esta unidad no está asignada a tu cuenta.",
  gps:      "Activa la ubicación para que los estudiantes vean la unidad.",
  servidor: "No se pudo conectar con el servidor. Intenta de nuevo.",
};

export default function ErrorBanner({ tipo, mensaje, onClose }) {
  const texto = mensaje || MENSAJES[tipo] || "Ocurrió un error inesperado.";

  return (
    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
      <svg
        className="text-red-500 mt-0.5 flex-shrink-0"
        width="16" height="16" viewBox="0 0 20 20" fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-9a1 1 0 112 0v3a1 1 0 11-2 0V9zm1 5a1 1 0 100 2 1 1 0 000-2z"
          clipRule="evenodd"
        />
      </svg>
      <p className="flex-1 text-sm font-medium text-red-700 leading-snug">{texto}</p>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-red-400 hover:text-red-600 ml-2 flex-shrink-0 p-0.5"
          aria-label="Cerrar"
        >
          <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
