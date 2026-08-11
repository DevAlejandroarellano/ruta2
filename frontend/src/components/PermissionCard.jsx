// frontend/src/components/PermissionCard.jsx
// Pantalla que explica al chofer por qué se necesita el GPS
// y cómo activarlo. Sin lenguaje técnico.
//
// Props:
//   onReintentar (function) - callback para reintentar activar GPS

export default function PermissionCard({ onReintentar }) {
  return (
    <div className="flex flex-col items-center text-center gap-4 bg-amber-50 border border-amber-200 rounded-2xl px-6 py-8">
      <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
        <svg
          className="text-amber-600"
          width="30" height="30" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          <circle cx="12" cy="9" r="2.5"/>
        </svg>
      </div>

      <div>
        <h3 className="text-base font-black text-gray-800 mb-1">
          Permiso de ubicación requerido
        </h3>
        <p className="text-sm text-gray-600 leading-relaxed">
          Activa la ubicación para que los estudiantes puedan ver la unidad en tiempo real.
        </p>
      </div>

      <ol className="text-left text-sm text-gray-600 space-y-1.5 w-full bg-white/60 rounded-xl px-4 py-3">
        <li className="flex items-start gap-2">
          <span className="text-amber-600 font-bold flex-shrink-0">1.</span>
          Abre la configuración de tu navegador.
        </li>
        <li className="flex items-start gap-2">
          <span className="text-amber-600 font-bold flex-shrink-0">2.</span>
          Busca «Permisos de sitio» o «Ubicación».
        </li>
        <li className="flex items-start gap-2">
          <span className="text-amber-600 font-bold flex-shrink-0">3.</span>
          Permite el acceso a ubicación para esta app.
        </li>
      </ol>

      {onReintentar && (
        <button
          type="button"
          onClick={onReintentar}
          className="mt-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-bold text-sm transition-colors"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
