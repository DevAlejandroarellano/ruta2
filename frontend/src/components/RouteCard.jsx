// frontend/src/components/RouteCard.jsx
//
// Tarjeta de "Detalle de ruta": nombre, color, origen/destino,
// disponibilidad de unidad, paradas reales y tarifas.
// Solo presenta lo que recibe por props; no calcula ni consulta nada.

import { FaBus, FaMapMarkerAlt, FaRoute, FaCheckCircle, FaTimesCircle } from "react-icons/fa";
import { TARIFAS } from "../configuracion/tarifas";

export default function RouteCard({ ruta, disponible, abierta, onToggle }) {
  const paradas = ruta.paradas || [];
  const origen  = paradas[0];
  const destino = paradas[paradas.length - 1];

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden transition hover:shadow-lg">

      {/* CABECERA */}
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 p-4 md:p-5 cursor-pointer hover:bg-gray-50 transition text-left"
        onClick={onToggle}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="p-2.5 rounded-xl flex-shrink-0 text-white"
            style={{ backgroundColor: ruta.color || "#378ADD" }}
          >
            <FaBus size={18} />
          </span>
          <div className="min-w-0">
            <h3 className="text-lg md:text-xl font-bold text-gray-900 truncate">{ruta.nombre}</h3>
            {origen && destino && (
              <p className="text-sm text-gray-500 truncate">
                {origen.nombre} → {destino.nombre}
              </p>
            )}
            <span
              className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                disponible
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-gray-100 text-gray-500 border-gray-200"
              }`}
            >
              {disponible ? <FaCheckCircle size={10} /> : <FaTimesCircle size={10} />}
              {disponible ? "Unidad disponible" : "Sin unidad en servicio"}
            </span>
          </div>
        </div>
        <span className="text-gray-400 text-lg flex-shrink-0">{abierta ? "▲" : "▼"}</span>
      </button>

      {/* CONTENIDO DESPLEGABLE */}
      {abierta && (
        <div className="px-5 md:px-6 pb-5 space-y-4 border-t border-gray-100 pt-4">

          {/* PARADAS */}
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
              <FaRoute className="text-blue-500" /> Paradas ({paradas.length})
            </p>
            <ol className="space-y-1.5">
              {paradas.map((parada) => (
                <li key={parada.id} className="flex items-center gap-2 text-sm text-gray-700">
                  <FaMapMarkerAlt className="text-blue-400 flex-shrink-0" size={12} />
                  <span>{parada.nombre}</span>
                </li>
              ))}
            </ol>
          </div>

          {/* TARIFAS */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Tarifas</p>
            <div className="grid grid-cols-3 gap-2">
              {TARIFAS.map((tarifa) => {
                const Icono = tarifa.icon;
                return (
                  <div
                    key={tarifa.id}
                    className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border border-gray-100 bg-gray-50 text-center"
                  >
                    <Icono className="text-gray-500" size={16} />
                    <span className="text-[11px] font-semibold text-gray-600 leading-tight">{tarifa.nombre}</span>
                    <span className="text-sm font-black text-gray-900">${tarifa.precio}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
