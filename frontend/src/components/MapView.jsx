// frontend/src/components/MapView.jsx
//
// Mapa en tiempo real para la vista del ESTUDIANTE.
// Cambios vs versión anterior:
//   - GPS polling cambia de obtenerUnidades() → consultarGpsTodas()
//     para recibir conexion.en_linea y segundos_desde_actualizacion.
//   - Intervalo: 3 s → 10 s (según guía de implementación).
//   - Marcador del camión se vuelve gris cuando en_linea=false.
//   - TarjetaUnidad recibe prop `conexion` para mostrar estado offline.
//   - Si la unidad nunca ha enviado GPS (latitud=null), no se coloca marcador.

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { FaBus, FaInfoCircle, FaSpinner, FaExclamationTriangle } from "react-icons/fa";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../configuracion/firebase";

import { obtenerRutas, obtenerParadasDeRuta, obtenerUnidades, obtenerEstimacionUnidad } from "../servicios/rutas.servicio";
import { consultarGpsTodas } from "../servicios/gps.servicio";

import TarjetaUnidad from "./TarjetaUnidad";
import { normalizarEstadoUnidad } from "../utils/estadoUnidad";
import { TARIFAS } from "../configuracion/tarifas";

const DURANGO_CENTER  = [24.0277, -104.6532];
const ZOOM_INICIAL    = 13;
const INTERVALO_GPS   = 10000;   // 10 s — en línea con la guía UI/UX

import { API_URL } from "../configuracion/api";

function fixLeafletIcon() {
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl:       "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl:     "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  });
}

// ── Icono del camión ─────────────────────────────────────────────
// enLinea=false → color gris y opacidad reducida.
function crearIconoBus(color, estado, enLinea = true) {
  const estadoNormalizado = normalizarEstadoUnidad(estado);
  const activo            = estadoNormalizado !== "fuera_servicio";

  // Si está desconectado forzamos el color gris
  const colorEfectivo     = enLinea ? color : "#6b7280";
  const opacidad          = (enLinea && activo) ? 1 : 0.5;

  const insignia =
    !enLinea
      ? `<div style="position:absolute;top:-4px;right:-4px;width:14px;height:14px;border-radius:50%;background:#6b7280;border:2px solid white;display:flex;align-items:center;justify-content:center;font-size:8px;">✕</div>`
      : estadoNormalizado === "mantenimiento"
      ? `<div style="position:absolute;top:-4px;right:-4px;width:14px;height:14px;border-radius:50%;background:#f59e0b;border:2px solid white;font-size:8px;display:flex;align-items:center;justify-content:center;">🔧</div>`
      : "";

  return L.divIcon({
    html: `
      <div style="position:relative;">
        <div style="
          background:${colorEfectivo};
          width:36px;height:36px;border-radius:50%;
          border:3px solid white;
          display:flex;align-items:center;justify-content:center;
          font-size:18px;opacity:${opacidad};
          box-shadow:0 4px 12px rgba(0,0,0,0.25);
        ">🚌</div>
        ${insignia}
      </div>`,
    className: "",
    iconSize:   [36, 36],
    iconAnchor: [18, 18],
  });
}

function crearIconoParada(color) {
  return L.divIcon({
    html: `<div style="background:white;width:14px;height:14px;border-radius:50%;border:3.5px solid ${color};box-shadow:0 2px 6px rgba(0,0,0,0.2);"></div>`,
    className:  "",
    iconSize:   [14, 14],
    iconAnchor: [7, 7],
  });
}

// ── Renderiza TarjetaUnidad (React) dentro del popup de Leaflet ──
function renderizarPopupUnidad(
  raizesPopup, unidad, nombreRuta, colorRuta,
  { estimacion = null, cargando = false, error = null, conexion = null, espera = null } = {}
) {
  let raiz = raizesPopup.current[unidad.id];

  if (!raiz) {
    const contenedor = document.createElement("div");
    raiz = { root: createRoot(contenedor), contenedor };
    raizesPopup.current[unidad.id] = raiz;
  }

  raiz.root.render(
    <TarjetaUnidad
      unidad={unidad}
      nombreRuta={nombreRuta}
      colorRuta={colorRuta}
      estimacion={estimacion}
      cargando={cargando}
      error={error}
      conexion={conexion}
      espera={espera}
    />
  );

  return raiz.contenedor;
}

export default function MapView() {
  const mapRef          = useRef(null);
  const mapInstanceRef  = useRef(null);
  const marcadoresBusRef = useRef({});
  const polylinesRef    = useRef({});
  const raizesPopupRef  = useRef({});

  const [rutas,           setRutas]           = useState([]);
  const [unidadIds,       setUnidadIds]       = useState([]);
  const [cargando,        setCargando]        = useState(true);
  const [error,           setError]           = useState(null);
  const [errorGps,        setErrorGps]        = useState(false);
  const [rutaSeleccionada, setRutaSeleccionada] = useState(null);
  const [tarifaActiva,    setTarifaActiva]    = useState(TARIFAS[0]);
  const [guardandoTarifa, setGuardandoTarifa] = useState(false);
  const [mensajePerfil,   setMensajePerfil]   = useState("");

  // ── 1. INICIALIZAR MAPA ────────────────────────────────────────
  useEffect(() => {
    if (mapInstanceRef.current) return;

    fixLeafletIcon();
    const map = L.map(mapRef.current, { center: DURANGO_CENTER, zoom: ZOOM_INICIAL, zoomControl: false });
    L.control.zoom({ position: "topright" }).addTo(map);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    mapInstanceRef.current = map;

    return () => {
      Object.values(raizesPopupRef.current).forEach(({ root }) => root.unmount());
      raizesPopupRef.current = {};
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // ── 2. RECALCULAR TAMAÑO ───────────────────────────────────────
  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => mapInstanceRef.current.invalidateSize(), 200);
    }
  }, [rutaSeleccionada]);

  // ── 3. CARGAR PERFIL DE USUARIO ────────────────────────────────
  useEffect(() => {
    const cancelar = onAuthStateChanged(auth, async (usuarioFirebase) => {
      if (!usuarioFirebase) return;
      try {
        const token     = await usuarioFirebase.getIdToken();
        const respuesta = await fetch(`${API_URL}/usuarios/perfil`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
        });
        const perfil = await respuesta.json();
        if (!respuesta.ok) throw new Error(perfil.mensaje || "No se pudo obtener el perfil.");

        const tarifaUsuario = TARIFAS.find((t) => t.tipoUsuario === perfil.tipo_usuario);
        if (tarifaUsuario) setTarifaActiva(tarifaUsuario);
      } catch (errorPerfil) {
        console.error("Error cargando perfil:", errorPerfil);
        setMensajePerfil("No se pudo cargar el tipo de usuario.");
      }
    });
    return () => cancelar();
  }, []);

  // ── 4. CARGAR RUTAS + PARADAS + UNIDADES (IDs) ────────────────
  useEffect(() => {
    async function cargarDatos() {
      try {
        setCargando(true);

        // Rutas con sus paradas
        const rutasData = await obtenerRutas();
        const rutasConParadas = await Promise.all(
          rutasData.map(async (ruta) => {
            const paradas = await obtenerParadasDeRuta(ruta.id);
            return { ...ruta, paradas };
          })
        );
        setRutas(rutasConParadas);

        // IDs de unidades (para el polling GPS)
        const unidades = await obtenerUnidades();
        setUnidadIds(unidades.map((u) => u.id));

        const map = mapInstanceRef.current;
        if (!map) return;

        rutasConParadas.forEach((ruta) => {
          const coordenadas = ruta.paradas.map((p) => [
            parseFloat(p.latitud),
            parseFloat(p.longitud),
          ]);
          const polyline = L.polyline(coordenadas, { color: ruta.color, weight: 5, opacity: 0.8 }).addTo(map);
          polylinesRef.current[ruta.id] = polyline;

          ruta.paradas.forEach((parada) => {
            L.marker(
              [parseFloat(parada.latitud), parseFloat(parada.longitud)],
              { icon: crearIconoParada(ruta.color) }
            )
              .bindTooltip(`🚏 ${parada.nombre}`, { direction: "top" })
              .bindPopup(`<b>🚏 ${parada.nombre}</b><br><small style="color:${ruta.color}">${ruta.nombre}</small>`)
              .addTo(map);
          });
        });
      } catch (err) {
        console.error(err);
        setError("Error al conectar con las rutas.");
      } finally {
        setCargando(false);
      }
    }

    cargarDatos();
  }, []);

  // ── 5. POLLING GPS (endpoint real con en_linea) ────────────────
  useEffect(() => {
    if (unidadIds.length === 0) return;

    async function actualizarCamiones() {
      try {
        // Consulta el nuevo endpoint GPS por cada unidad conocida
        const resultadosGps = await consultarGpsTodas(unidadIds);

        // Si todas las unidades fallaron, el backend probablemente está
        // caído: avisar sin romper el mapa (paradas/rutas ya cargadas).
        setErrorGps(resultadosGps.length === 0 && unidadIds.length > 0);

        const map = mapInstanceRef.current;
        if (!map) return;

        resultadosGps.forEach((datos) => {
          const { unidad, ruta: rutaGps, conexion, espera } = datos;

          const lat = parseFloat(unidad.latitud);
          const lng = parseFloat(unidad.longitud);

          // Sin coordenadas aún: no colocar marcador
          if (!unidad.latitud || !unidad.longitud || isNaN(lat) || isNaN(lng)) return;

          // Color y nombre vienen del endpoint GPS o del estado local de rutas
          const rutaLocal   = rutas.find((r) => r.id === unidad.ruta_id);
          const color       = rutaGps?.color    || rutaLocal?.color    || "#378ADD";
          const nombreRuta  = rutaGps?.nombre   || rutaLocal?.nombre;
          const enLinea     = conexion?.en_linea ?? false;

          let marker = marcadoresBusRef.current[unidad.id];

          if (marker) {
            // Mover marcador existente + actualizar icono según en_linea
            marker.setLatLng([lat, lng]);
            marker.setIcon(crearIconoBus(color, unidad.estado, enLinea));
          } else {
            // Crear marcador nuevo
            const contenidoPopup = renderizarPopupUnidad(
              raizesPopupRef, unidad, nombreRuta, color,
              { cargando: true, conexion, espera }
            );
            marker = L.marker([lat, lng], {
              icon: crearIconoBus(color, unidad.estado, enLinea),
              zIndexOffset: 1000,
            })
              .bindPopup(contenidoPopup, {
                className: "popup-unidad",
                minWidth:  240,
                maxWidth:  280,
                closeButton: true,
              })
              .addTo(map);
            marcadoresBusRef.current[unidad.id] = marker;
          }

          // Actualizar popup con estado de conexión
          if (!enLinea || normalizarEstadoUnidad(unidad.estado) === "fuera_servicio") {
            // Offline o fuera de servicio: mostrar panel de desconexión
            renderizarPopupUnidad(raizesPopupRef, unidad, nombreRuta, color, { conexion, espera });
            return;
          }

          // En línea: también pedir ETA/siguiente parada
          renderizarPopupUnidad(raizesPopupRef, unidad, nombreRuta, color, { cargando: true, conexion, espera });
          obtenerEstimacionUnidad(unidad.id)
            .then((estimacion) => {
              renderizarPopupUnidad(raizesPopupRef, unidad, nombreRuta, color, { estimacion, conexion, espera });
            })
            .catch(() => {
              renderizarPopupUnidad(raizesPopupRef, unidad, nombreRuta, color, {
                error:   "No se pudo obtener la información de la unidad",
                conexion,
                espera,
              });
            });
        });
      } catch (err) {
        console.error("Error GPS:", err);
        setErrorGps(true);
      }
    }

    // Ejecutar inmediatamente y luego cada INTERVALO_GPS
    actualizarCamiones();
    const intervalo = setInterval(actualizarCamiones, INTERVALO_GPS);
    return () => clearInterval(intervalo);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unidadIds, rutas]);

  // ── 6. CAMBIO DE TARIFA ────────────────────────────────────────
  const manejarCambioTarifa = async (tarifa) => {
    const usuarioFirebase = auth.currentUser;
    if (!usuarioFirebase) {
      setMensajePerfil("Debes iniciar sesión para actualizar tu tipo de usuario.");
      return;
    }
    if (tarifaActiva.id === tarifa.id) return;

    try {
      setGuardandoTarifa(true);
      setMensajePerfil("");
      const token     = await usuarioFirebase.getIdToken();
      const respuesta = await fetch(`${API_URL}/usuarios/perfil`, {
        method:  "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body:    JSON.stringify({ tipoUsuario: tarifa.tipoUsuario }),
      });
      const perfilActualizado = await respuesta.json();
      if (!respuesta.ok) throw new Error(perfilActualizado.mensaje || "No se pudo actualizar el perfil.");

      setTarifaActiva(tarifa);
      setMensajePerfil(`Perfil actualizado como ${tarifa.nombre}.`);
    } catch (errorPerfil) {
      console.error("Error actualizando perfil:", errorPerfil);
      setMensajePerfil(errorPerfil.message || "Error actualizando el tipo de usuario.");
    } finally {
      setGuardandoTarifa(false);
    }
  };

  // ── 7. SELECCIÓN DE RUTA ───────────────────────────────────────
  const manejarSeleccionRuta = (ruta) => {
    const map      = mapInstanceRef.current;
    const polyline = polylinesRef.current[ruta.id];

    if (rutaSeleccionada?.id === ruta.id) {
      setRutaSeleccionada(null);
      map.setView(DURANGO_CENTER, ZOOM_INICIAL);
    } else {
      setRutaSeleccionada(ruta);
      if (polyline) map.fitBounds(polyline.getBounds(), { padding: [40, 40] });
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="w-full bg-white rounded-2xl md:rounded-3xl shadow-xl border border-gray-100 overflow-hidden flex flex-col">

      {/* HEADER */}
      <div className="p-5 md:p-7 bg-white border-b border-gray-100 flex flex-col gap-5 md:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight flex items-center gap-2 md:gap-3">
              <FaBus className="text-blue-600" />
              Explorador de Rutas
            </h3>
            <p className="text-sm md:text-base text-gray-500">
              Monitoreo en tiempo real de los camiones de Durango
            </p>
          </div>
          <span className="inline-flex items-center gap-2 text-xs md:text-sm font-bold uppercase tracking-wider text-gray-400 self-start sm:self-center">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            En vivo
          </span>
        </div>

        {/* SELECTOR DE TARIFA */}
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 md:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3 md:mb-4">
            <span className="text-xs md:text-sm uppercase tracking-wider font-extrabold text-gray-500">
              Tarifa · {tarifaActiva.nombre}
            </span>
            <span className="text-2xl md:text-3xl font-black text-gray-900">
              ${tarifaActiva.precio}.00{" "}
              <small className="text-xs md:text-sm font-semibold text-gray-400">MXN</small>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 md:gap-3">
            {TARIFAS.map((tarifa) => {
              const Icono   = tarifa.icon;
              const activa  = tarifaActiva.id === tarifa.id;
              return (
                <button
                  key={tarifa.id}
                  type="button"
                  onClick={() => manejarCambioTarifa(tarifa)}
                  disabled={guardandoTarifa}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2.5 md:py-3 px-2 rounded-xl border text-xs md:text-sm font-bold transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                    activa
                      ? `${tarifa.estilos} shadow-md`
                      : "bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:bg-gray-100"
                  }`}
                >
                  {guardandoTarifa && activa ? (
                    <FaSpinner size={16} className="animate-spin" />
                  ) : (
                    <Icono size={16} />
                  )}
                  <span className="text-center leading-tight">{tarifa.nombre}</span>
                </button>
              );
            })}
          </div>

          {mensajePerfil && (
            <p className="mt-3 text-sm text-center font-medium text-gray-600">
              {mensajePerfil}
            </p>
          )}
        </div>
      </div>

      {/* CONTENEDOR MAPA */}
      <div className="relative w-full flex flex-col lg:flex-row h-[460px] sm:h-[520px] lg:h-[620px]">

        {/* PANEL FLOTANTE DE RUTAS */}
        <div className="w-full lg:w-[340px] bg-white/95 lg:absolute lg:top-4 lg:left-4 lg:bottom-4 z-[500] lg:rounded-xl lg:shadow-2xl border-b lg:border border-gray-200 flex flex-col max-h-[200px] lg:max-h-none backdrop-blur-sm">
          <div className="p-3 bg-gray-50 border-b border-gray-100 font-bold text-sm uppercase tracking-wider text-gray-500 flex items-center justify-between">
            <span>Líneas Disponibles</span>
            {rutaSeleccionada && (
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                Filtro Activo
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {cargando && (
              <div className="flex items-center justify-center py-6 gap-2 text-base text-gray-500">
                <FaSpinner className="animate-spin text-blue-600" />
                Cargando...
              </div>
            )}
            {error && (
              <div className="text-sm text-red-600 bg-red-50 p-2 rounded-lg flex items-center gap-2">
                <FaInfoCircle /> {error}
              </div>
            )}
            {!cargando && !error && rutas.length === 0 && (
              <div className="text-sm text-gray-400 text-center py-6 px-2">
                Aún no hay rutas disponibles.
              </div>
            )}
            {!cargando && !error && rutas.map((ruta) => {
              const estaSeleccionada = rutaSeleccionada?.id === ruta.id;
              return (
                <button
                  key={ruta.id}
                  type="button"
                  onClick={() => manejarSeleccionRuta(ruta)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3 ${
                    estaSeleccionada
                      ? "bg-blue-50 border-blue-300 shadow-sm font-semibold"
                      : "bg-white border-gray-100 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: ruta.color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-base font-bold text-gray-800 truncate">{ruta.nombre}</p>
                    <p className="text-sm text-gray-400 truncate">
                      {ruta.paradas?.length || 0} paradas
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* MAPA */}
        <div ref={mapRef} className="w-full h-full min-h-[300px] lg:min-h-full z-10" />
      </div>

      {/* FOOTER */}
      <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
        <span>Mapa de Durango · OpenStreetMap</span>
        {errorGps ? (
          <span className="flex items-center gap-1.5 font-medium text-amber-600">
            <FaExclamationTriangle size={11} />
            Sin conexión con el servidor
          </span>
        ) : (
          <span className="flex items-center gap-1 font-medium text-gray-500">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            GPS Activo ({INTERVALO_GPS / 1000}s)
          </span>
        )}
      </div>
    </div>
  );
}