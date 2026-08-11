// frontend/src/components/StatusBadge.jsx
// Insignia visual del estado de conexión GPS de una unidad.
// Props:
//   enLinea   (bool)   - true si GPS actualizado hace ≤60s
//   precision (number) - precisión en metros (opcional)

export default function StatusBadge({ enLinea, precision }) {
  if (enLinea && precision !== null && precision !== undefined && precision > 50) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
        <svg width="10" height="10" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M10 2a8 8 0 100 16A8 8 0 0010 2zm0 3a1 1 0 011 1v4a1 1 0 11-2 0V6a1 1 0 011-1zm0 8a1 1 0 100 2 1 1 0 000-2z"/>
        </svg>
        Señal GPS débil
      </span>
    );
  }

  if (enLinea) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
        Unidad en línea
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full border bg-gray-100 text-gray-500 border-gray-200">
      <span className="w-1.5 h-1.5 rounded-full bg-gray-400 flex-shrink-0" />
      Desconectada
    </span>
  );
}
