// frontend/src/components/TarjetaUnidad.jsx
//
// Tarjeta de información del camión (popup del marcador en Leaflet).
// Responsabilidad UI/UX: presentar con jerarquía clara los datos que
// el backend devuelve (siguiente parada, ETA, distancia, conexión GPS).
// No calcula nada: solo organiza y comunica lo que recibe por props.
//
// Props nuevas vs versión anterior:
//   conexion  (object) - { en_linea, gps_reciente, segundos_desde_actualizacion }
//                        Campo del backend GPS que indica si la unidad está activa.

import {
  FaBus,
  FaClock,
  FaMapMarkerAlt,
  FaCheckCircle,
  FaBan,
  FaTools,
  FaExclamationTriangle,
  FaSpinner,
  FaSyncAlt,
} from "react-icons/fa";

import { normalizarEstadoUnidad } from "../utils/estadoUnidad";
import StatusBadge from "./StatusBadge";
import LastUpdateText from "./LastUpdateText";

const ESTADOS_UNIDAD = {
  en_servicio: {
    etiqueta: "En servicio",
    icon:     FaCheckCircle,
    estilos:  "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  fuera_servicio: {
    etiqueta: "Fuera de servicio",
    icon:     FaBan,
    estilos:  "bg-gray-100 text-gray-500 border-gray-200",
  },
  mantenimiento: {
    etiqueta: "Mantenimiento",
    icon:     FaTools,
    estilos:  "bg-amber-50 text-amber-700 border-amber-200",
  },
};

function InsigniaEstado({ estado, estadoNormalizado }) {
  const info =
    ESTADOS_UNIDAD[estadoNormalizado] || {
      etiqueta: estado || "Sin dato",
      icon:     FaCheckCircle,
      estilos:  "bg-emerald-50 text-emerald-700 border-emerald-200",
    };

  const Icono = info.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border ${info.estilos}`}
    >
      <Icono size={11} />
      {info.etiqueta}
    </span>
  );
}

function formatearDistancia(metros) {
  if (metros === null || metros === undefined) return "—";
  return metros >= 1000
    ? `${(metros / 1000).toFixed(1)} km`
    : `${Math.round(metros)} m`;
}

// ── Panel cuando la unidad está DESCONECTADA ─────────────────────
function PanelDesconectado({ conexion }) {
  const segundos = conexion?.segundos_desde_actualizacion;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2.5">
        <span className="w-2 h-2 rounded-full bg-gray-400 flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-gray-600">
            La unidad no ha enviado ubicación recientemente.
          </p>
          {segundos !== null && segundos !== undefined && (
            <LastUpdateText segundos={segundos} className="text-gray-400" />
          )}
        </div>
      </div>
      <p className="text-[11px] text-gray-400 text-center leading-snug px-1">
        El mapa mostrará la última posición conocida hasta que el chofer reanude el recorrido.
      </p>
    </div>
  );
}

export default function TarjetaUnidad({
  unidad,
  nombreRuta,
  colorRuta = "#2563eb",
  estimacion,
  cargando,
  error,
  conexion,           // ← { en_linea, gps_reciente, segundos_desde_actualizacion }
  espera,             // ← { parada_nombre, minutos_restantes, segundos_restantes }
}) {
  const estadoUnidad       = unidad?.estado;
  const estadoNormalizado  = normalizarEstadoUnidad(estadoUnidad);
  const fueraDeOperacion   =
    estadoNormalizado === "fuera_servicio" ||
    estadoNormalizado === "mantenimiento";

  // Si tenemos información de conexión, úsala; sino, asumir en línea
  const enLinea    = conexion ? conexion.en_linea : true;
  const precision  = unidad?.precision_gps_metros
    ? parseFloat(unidad.precision_gps_metros)
    : null;

  return (
    <div className="w-[240px] max-w-[78vw] font-sans">

      {/* ENCABEZADO: ruta + unidad */}
      <div
        className="flex items-center gap-2 px-3 py-2.5 rounded-t-xl"
        style={{ backgroundColor: colorRuta }}
      >
        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-white/20 text-white flex-shrink-0">
          <FaBus size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-white text-sm font-black leading-tight truncate">
            {nombreRuta || "Ruta"}
          </p>
          <p className="text-white/80 text-[11px] font-medium truncate">
            Unidad {unidad?.nombre || unidad?.id}
          </p>
        </div>
      </div>

      {/* CUERPO */}
      <div className="bg-white border border-t-0 border-gray-200 rounded-b-xl px-3 py-3 space-y-2.5">

        {/* ROW: estado operativo + estado GPS */}
        <div className="flex flex-wrap items-center gap-1.5">
          <InsigniaEstado
            estado={estadoUnidad}
            estadoNormalizado={estadoNormalizado}
          />
          {conexion && (
            <StatusBadge enLinea={enLinea} precision={precision} />
          )}
        </div>

        {/* TEMPORIZADOR DE SALIDA: el chofer está esperando en una parada */}
        {espera && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-100 text-emerald-600 flex-shrink-0">
              <FaClock size={13} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 leading-tight">
                En parada
              </p>
              <p className="text-sm font-bold text-emerald-800 leading-snug truncate">
                {espera.parada_nombre || "Terminal"}
              </p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-lg font-black text-emerald-700 leading-none">
                {espera.minutos_restantes}
                <span className="text-[11px] font-bold ml-0.5">min</span>
              </p>
              <p className="text-[9px] font-semibold text-emerald-500 uppercase tracking-wide">
                para salir
              </p>
            </div>
          </div>
        )}

        {/* CUERPO PRINCIPAL según combinación de estados */}
        {fueraDeOperacion ? (
          <p className="text-xs text-gray-500 leading-snug pt-0.5">
            Esta unidad no está circulando por su ruta en este momento.
          </p>
        ) : !enLinea ? (
          <PanelDesconectado conexion={conexion} />
        ) : error ? (
          <div className="flex items-start gap-2 text-red-600 pt-0.5">
            <FaExclamationTriangle size={13} className="mt-0.5 flex-shrink-0" />
            <p className="text-xs font-medium leading-snug">{error}</p>
          </div>
        ) : cargando || !estimacion ? (
          <div className="flex items-center gap-2 text-gray-400 pt-0.5">
            <FaSpinner size={13} className="animate-spin" />
            <p className="text-xs font-medium">Actualizando unidad...</p>
          </div>
        ) : (
          <>
            {/* SIGUIENTE PARADA */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Siguiente parada
              </p>
              <p className="text-sm font-bold text-gray-800 leading-snug truncate">
                {estimacion.siguiente_parada?.nombre ?? "Sin datos"}
              </p>
            </div>

            {/* ETA: dato con mayor jerarquía visual */}
            <div className="flex items-end justify-between bg-blue-50 rounded-lg px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-blue-700">
                <FaClock size={14} />
                <span className="text-[11px] font-bold uppercase tracking-wide">
                  Llegada
                </span>
              </div>
              {estimacion.tiempo_estimado_minutos === 0 ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 text-sm font-black">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Llegando
                </span>
              ) : (
                <span className="text-2xl font-black text-blue-700 leading-none">
                  {estimacion.tiempo_estimado_minutos ?? "—"}
                  <span className="text-xs font-bold ml-1">min</span>
                </span>
              )}
            </div>

            {/* DISTANCIA: dato secundario */}
            <div className="flex items-center gap-1.5 text-gray-500">
              <FaMapMarkerAlt size={12} />
              <span className="text-xs font-medium">
                {formatearDistancia(estimacion.distancia_metros)} de distancia
              </span>
            </div>

            {/* PRECISIÓN GPS cuando disponible */}
            {precision !== null && (
              <p className="text-[10px] text-gray-400">
                Precisión GPS: ~{Math.round(precision)} m
              </p>
            )}

            {estimacion.reinicia_recorrido && (
              <div className="flex items-center gap-1.5 text-blue-600 bg-blue-50 rounded-lg px-2 py-1">
                <FaSyncAlt size={11} />
                <span className="text-[11px] font-semibold">
                  Reiniciando recorrido
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
