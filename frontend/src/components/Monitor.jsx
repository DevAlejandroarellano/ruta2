// frontend/src/components/Monitor.jsx
//
// PANEL DE SUPERVISION OPERATIVA (Fase 6).
//
// La web SUPERVISA y ADMINISTRA (las apps moviles operan y
// consultan). Flujo de datos, identico al validado en moviles:
//
//   REST primero (estado inicial y al volver a la pestana)
//   → Socket.IO como mecanismo principal (rooms ruta:<id>)
//   → polling de respaldo: 30 s con socket / 10 s sin socket /
//     pausado con la pestana oculta
//   → en cada reconexion: re-suscripcion + resync REST.
//
// Honestidad de datos: ubicaciones con mas de 120 s se marcan
// como NO tiempo real; velocidad/rumbo solo se muestran si el
// backend los proporciona ("No disponible" en caso contrario).
// Nunca se muestra chofer_uid ni informacion interna.

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

import {
  obtenerRutas,
  obtenerParadasDeRuta,
  obtenerUnidades,
  obtenerEstimacionUnidad,
} from "../servicios/rutas.servicio";

import { consultarUbicacionUnidad } from "../servicios/gps.servicio";

import {
  listarJornadas,
  listarRecorridos,
} from "../servicios/admin.servicio";

import {
  conectarSocketMonitor,
  desconectarSocket,
} from "../servicios/socket.cliente";

import { restanteHasta } from "../servicios/tiempo";

import {
  unidadDesdeRest,
  aplicarEvento,
  estadoVisibleUnidad,
  paradasAlcanzadas,
  paradasEnOrdenDeViaje,
  resumenDashboard,
  filtrarUnidades,
  intervaloPolling,
  formatearVelocidad,
  formatearRumbo,
  formatearHace,
  ESTADOS_UI,
  ESTADOS_FILTRO_UNIDAD,
  INCIDENTES,
} from "../estado/monitoreo";


// ── Cuenta regresiva sincronizada (tick propio de 1 s) ──────────
function CuentaRegresiva({ saleEn }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const ms = restanteHasta(saleEn);
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");

  return (
    <span className="font-mono font-bold tabular-nums">
      {m}:{s}
    </span>
  );
}


// ── Chip de estado (texto + color, accesible) ───────────────────
function ChipEstado({ clave }) {
  const ui = ESTADOS_UI[clave] ?? ESTADOS_UI.sin_informacion;
  return (
    <span
      className="inline-block px-2.5 py-1 rounded-full text-white text-xs font-bold tracking-wide whitespace-nowrap"
      style={{ backgroundColor: ui.color }}
    >
      {ui.texto}
    </span>
  );
}


function DireccionBadge({ direccion }) {
  if (!direccion) { return <span className="text-gray-400">—</span>; }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
      {direccion === "regreso" ? "◀ REGRESO" : "IDA ▶"}
    </span>
  );
}


function fechaCorta(iso) {
  if (!iso) { return "—"; }
  const d = new Date(iso);
  return d.toLocaleString("es-MX", {
    day: "2-digit", month: "short",
    hour: "2-digit", minute: "2-digit",
  });
}



export default function Monitor({ rol }) {

  const esAdmin = rol === "admin";

  // ── Estado principal ──────────────────────────────────────────
  const [rutas, setRutas] = useState([]);
  const [paradasPorRuta, setParadasPorRuta] = useState({});
  const [unidades, setUnidades] = useState([]);
  const [unidadSel, setUnidadSel] = useState(null);

  const [pestana, setPestana] = useState("monitor"); // monitor|jornadas|recorridos
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // Conexion
  const [socketOk, setSocketOk] = useState(false);
  const [restFallo, setRestFallo] = useState(false);
  const [visible, setVisible] = useState(true);
  const socketPrevioRef = useRef(false);

  // Tick lento (10 s) para obsolescencia
  const [ahoraLento, setAhoraLento] = useState(Date.now());

  // Filtros de la tabla
  const [filtros, setFiltros] = useState({
    rutaId: null, estado: null, soloEnVivo: false, soloIncidentes: false,
  });

  // Supervision (admin)
  const [jornadas, setJornadas] = useState([]);
  const [filtroJornadas, setFiltroJornadas] = useState("");
  const [recorridos, setRecorridos] = useState([]);
  const [filtroRecorridosJornada, setFiltroRecorridosJornada] = useState(null);

  // Mapa Leaflet
  const mapaDivRef = useRef(null);
  const mapaRef = useRef(null);
  const marcadoresRef = useRef(new Map());
  const capaParadasRef = useRef(null);


  // ── Hidratacion REST ──────────────────────────────────────────
  const hidratar = useCallback(async () => {
    try {
      const base = await obtenerUnidades();

      const lista = await Promise.all(
        base.map(async (u) => {
          const [ubic, est] = await Promise.all([
            consultarUbicacionUnidad(u.id).catch(() => null),
            obtenerEstimacionUnidad(u.id).catch(() => null),
          ]);
          return unidadDesdeRest(u, ubic, est, Date.now());
        })
      );

      setUnidades(lista);
      setRestFallo(false);
    } catch {
      // Conservar el ultimo estado conocido; el banner avisa.
      setRestFallo(true);
    }
  }, []);


  const cargarSupervision = useCallback(async () => {
    if (!esAdmin) { return; }
    try {
      const [js, rs] = await Promise.all([
        listarJornadas(filtroJornadas || undefined),
        listarRecorridos(
          filtroRecorridosJornada
            ? { jornadaId: filtroRecorridosJornada }
            : {}
        ),
      ]);
      setJornadas(js);
      setRecorridos(rs);
    } catch {
      // Silencioso: la seccion muestra "sin datos" y el banner
      // general de conexion ya avisa de problemas de red.
    }
  }, [esAdmin, filtroJornadas, filtroRecorridosJornada]);


  // ── Carga inicial: REST primero, despues Socket.IO ────────────
  useEffect(() => {
    let cancelado = false;

    (async () => {
      try {
        const rs = await obtenerRutas();
        if (cancelado) { return; }
        setRutas(rs);

        const mapa = {};
        await Promise.all(
          rs.map(async (r) => {
            try {
              const ps = await obtenerParadasDeRuta(r.id);
              mapa[r.id] = ps
                .filter((p) => p.latitud != null && p.longitud != null)
                .map((p) => ({
                  id: p.id, nombre: p.nombre, orden: p.orden,
                  latitud: Number(p.latitud), longitud: Number(p.longitud),
                }))
                .sort((a, b) => a.orden - b.orden);
            } catch { mapa[r.id] = []; }
          })
        );
        if (cancelado) { return; }
        setParadasPorRuta(mapa);

        await hidratar();

        conectarSocketMonitor(
          rs.map((r) => r.id),
          (nombre, datos) => {
            setUnidades((prev) => aplicarEvento(prev, nombre, datos, Date.now()));
          },
          (conectado) => {
            if (!socketPrevioRef.current && conectado) {
              // Reconexion: recuperar estado por REST.
              hidratar();
            }
            socketPrevioRef.current = conectado;
            setSocketOk(conectado);
          }
        );
      } catch (e) {
        if (!cancelado) { setError(e.message); }
      } finally {
        if (!cancelado) { setCargando(false); }
      }
    })();

    return () => {
      cancelado = true;
      desconectarSocket();
    };
  }, [hidratar]);


  // ── Visibilidad de la pestana ─────────────────────────────────
  useEffect(() => {
    const alCambiar = () => {
      const activa = document.visibilityState === "visible";
      setVisible(activa);
      if (activa) { hidratar(); }
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, [hidratar]);


  // ── Polling de respaldo ───────────────────────────────────────
  useEffect(() => {
    const ms = intervaloPolling(socketOk, visible);
    if (ms === null) { return; }
    const t = setInterval(hidratar, ms);
    return () => clearInterval(t);
  }, [socketOk, visible, hidratar]);


  // Tick lento
  useEffect(() => {
    if (!visible) { return; }
    const t = setInterval(() => setAhoraLento(Date.now()), 10000);
    return () => clearInterval(t);
  }, [visible]);


  // Supervision al cambiar de pestana / filtros
  useEffect(() => {
    if (pestana === "jornadas" || pestana === "recorridos") {
      cargarSupervision();
    }
  }, [pestana, cargarSupervision]);


  // ── Mapa Leaflet ──────────────────────────────────────────────
  useEffect(() => {
    if (pestana !== "monitor" || cargando || !mapaDivRef.current) { return; }
    if (mapaRef.current) { return; }

    const mapa = L.map(mapaDivRef.current, {
      center: [24.012, -104.63],
      zoom: 13,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(mapa);

    mapaRef.current = mapa;

    return () => {
      mapa.remove();
      mapaRef.current = null;
      marcadoresRef.current = new Map();
      capaParadasRef.current = null;
    };
  }, [pestana, cargando]);


  // Paradas y polylines (una vez por ruta)
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa || capaParadasRef.current) { return; }

    const capa = L.layerGroup().addTo(mapa);
    const todas = [];

    for (const r of rutas) {
      const ps = paradasPorRuta[r.id] ?? [];
      if (ps.length > 1) {
        L.polyline(
          ps.map((p) => [p.latitud, p.longitud]),
          { color: r.color || "#208AEF", weight: 4, opacity: 0.8 }
        ).addTo(capa);
      }
      for (const p of ps) {
        todas.push([p.latitud, p.longitud]);
        L.circleMarker([p.latitud, p.longitud], {
          radius: 6, color: r.color || "#208AEF",
          weight: 3, fillColor: "#fff", fillOpacity: 1,
        })
          .bindTooltip(`${p.orden}. ${p.nombre}`)
          .addTo(capa);
      }
    }

    capaParadasRef.current = capa;

    if (todas.length > 1) {
      mapa.fitBounds(todas, { padding: [40, 40] });
    }
  }, [rutas, paradasPorRuta, cargando, pestana, ahoraLento]);


  // Marcadores de unidades (actualizar posicion SIN recrear el mapa)
  useEffect(() => {
    const mapa = mapaRef.current;
    if (!mapa) { return; }

    for (const u of unidades) {
      if (u.lat == null || u.lng == null) { continue; }

      const vista = estadoVisibleUnidad(u, ahoraLento);
      const enVivo = u.enLinea && !vista.obsoleta;

      const icono = L.divIcon({
        className: "",
        html: `<div style="
          width:38px;height:38px;border-radius:50%;
          display:flex;align-items:center;justify-content:center;
          font-size:17px;border:3px solid ${u.incidente ? "#d1382c" : "#fff"};
          background:${enVivo ? (u.rutaColor || "#208AEF") : "#94a3b8"};
          box-shadow:0 2px 6px rgba(0,0,0,.35);
          ${unidadSel === u.id ? "transform:scale(1.18);" : ""}
        ">${u.incidente ? "⚠️" : "🚍"}</div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19],
      });

      const existente = marcadoresRef.current.get(u.id);

      if (existente) {
        existente.setLatLng([u.lat, u.lng]);
        existente.setIcon(icono);
      } else {
        const marcador = L.marker([u.lat, u.lng], { icon: icono })
          .addTo(mapa)
          .on("click", () => setUnidadSel(u.id));
        marcadoresRef.current.set(u.id, marcador);
      }
    }
  }, [unidades, ahoraLento, unidadSel]);


  // ── Derivados ────────────────────────────────────────────────
  const resumen = resumenDashboard(unidades, ahoraLento);
  const unidadesFiltradas = filtrarUnidades(unidades, filtros, ahoraLento);
  const seleccionada = unidades.find((u) => u.id === unidadSel) ?? null;
  const vistaSel = seleccionada ? estadoVisibleUnidad(seleccionada, ahoraLento) : null;
  const paradasSel = seleccionada ? (paradasPorRuta[seleccionada.rutaId] ?? []) : [];
  const alcanzadasSel = seleccionada
    ? paradasAlcanzadas(paradasSel, seleccionada.viaje, seleccionada.ultimaParadaId)
    : new Set();
  const jornadaDeSeleccionada = esAdmin && seleccionada
    ? jornadas.find((j) => j.unidad_id === seleccionada.id && j.estado === "activa") ?? null
    : null;


  // ── Render ───────────────────────────────────────────────────
  if (cargando) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-3 p-8">
        <p className="text-lg font-bold text-gray-800">No se pudo cargar el panel</p>
        <p className="text-sm text-gray-500">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">

      {/* BARRA SUPERIOR */}
      <header className="bg-gray-900 text-white px-4 md:px-6 py-3 flex flex-wrap items-center gap-4 sticky top-0 z-[1100]">
        <h1 className="text-lg md:text-xl font-black tracking-tight">
          🚍 Ruta Durango · Supervisión
        </h1>

        {/* Estado de conexion (texto + icono, no solo color) */}
        <span
          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
            socketOk
              ? "bg-green-500/20 text-green-300"
              : restFallo
                ? "bg-red-500/20 text-red-300"
                : "bg-yellow-500/20 text-yellow-300"
          }`}
        >
          {socketOk
            ? "● Tiempo real conectado"
            : restFallo
              ? "✕ Sin conexión · última información"
              : "↻ Reconectando…"}
        </span>

        <nav className="flex items-center gap-2 ml-auto text-sm font-bold">
          <button
            onClick={() => setPestana("monitor")}
            className={`px-3 py-1.5 rounded-lg ${pestana === "monitor" ? "bg-white text-gray-900" : "hover:bg-white/10"}`}
          >
            Monitor
          </button>
          {esAdmin && (
            <>
              <button
                onClick={() => setPestana("jornadas")}
                className={`px-3 py-1.5 rounded-lg ${pestana === "jornadas" ? "bg-white text-gray-900" : "hover:bg-white/10"}`}
              >
                Jornadas
              </button>
              <button
                onClick={() => setPestana("recorridos")}
                className={`px-3 py-1.5 rounded-lg ${pestana === "recorridos" ? "bg-white text-gray-900" : "hover:bg-white/10"}`}
              >
                Recorridos
              </button>
              <Link to="/admin" className="px-3 py-1.5 rounded-lg hover:bg-white/10">
                Usuarios y unidades
              </Link>
            </>
          )}
          <Link to="/rutas" className="px-3 py-1.5 rounded-lg hover:bg-white/10">
            Vista pública
          </Link>
        </nav>
      </header>


      {/* ════════ PESTAÑA MONITOR ════════ */}
      {pestana === "monitor" && (
        <main className="p-4 md:p-6 space-y-5 max-w-[1500px] mx-auto">

          {/* TARJETAS RESUMEN */}
          <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { titulo: "En servicio", valor: resumen.enServicio, color: "text-blue-700" },
              { titulo: "En ruta", valor: resumen.enRuta, color: "text-green-700" },
              { titulo: "Esperando salida", valor: resumen.esperandoSalida, color: "text-amber-600" },
              { titulo: "En destino", valor: resumen.enDestino, color: "text-green-700" },
              { titulo: "Fuera de servicio", valor: resumen.fueraServicio, color: "text-gray-500" },
              { titulo: "GPS en vivo", valor: resumen.gpsEnVivo, color: "text-emerald-600" },
              { titulo: "Incidentes", valor: resumen.incidentes, color: resumen.incidentes > 0 ? "text-red-600" : "text-gray-500" },
            ].map((c) => (
              <div key={c.titulo} className="bg-white rounded-xl border border-gray-200 p-3 shadow-sm">
                <p className={`text-3xl font-black tabular-nums ${c.color}`}>{c.valor}</p>
                <p className="text-[11px] uppercase tracking-wide font-bold text-gray-500 mt-0.5">
                  {c.titulo}
                </p>
              </div>
            ))}
          </section>


          {/* MAPA + DETALLE */}
          <section className="grid lg:grid-cols-3 gap-4">

            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div ref={mapaDivRef} className="h-[420px] md:h-[500px] w-full" />
            </div>

            {/* PANEL DE DETALLE */}
            <aside className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-3 h-fit">
              {!seleccionada ? (
                <p className="text-sm text-gray-500 py-8 text-center">
                  Selecciona una unidad en el mapa o en la tabla para ver su detalle.
                </p>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-black text-gray-900">{seleccionada.nombre}</h2>
                      <p className="text-sm text-gray-500 font-semibold">{seleccionada.rutaNombre}</p>
                    </div>
                    <button
                      onClick={() => setUnidadSel(null)}
                      className="text-gray-400 hover:text-gray-600 text-xl leading-none"
                      aria-label="Cerrar detalle"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <ChipEstado clave={vistaSel.clave} />
                    <DireccionBadge direccion={seleccionada.viaje?.direccion} />
                  </div>

                  {/* Honestidad de datos */}
                  <p className={`text-xs font-bold ${vistaSel.obsoleta ? "text-red-600" : "text-green-700"}`}>
                    {vistaSel.obsoleta
                      ? `Ubicación no disponible en tiempo real · ${formatearHace(vistaSel.segundosDesde)}`
                      : `En vivo · ${formatearHace(vistaSel.segundosDesde)}`}
                  </p>

                  {seleccionada.incidente && (
                    <div className="bg-red-600 text-white rounded-lg p-3 text-sm font-bold">
                      ⚠️ {INCIDENTES[seleccionada.incidente.tipo] || "Incidente"}
                      {seleccionada.incidente.mensaje && (
                        <p className="font-normal text-red-100 mt-1">{seleccionada.incidente.mensaje}</p>
                      )}
                    </div>
                  )}

                  {vistaSel.clave === "esperando_salida" && seleccionada.viaje?.horaProgramadaSalida && (
                    <div className="bg-amber-500 text-white rounded-lg p-3">
                      <p className="text-[11px] font-bold tracking-wide">SALE DE {seleccionada.viaje.origen?.nombre?.toUpperCase() ?? "—"} EN</p>
                      <p className="text-2xl"><CuentaRegresiva saleEn={seleccionada.viaje.horaProgramadaSalida} /></p>
                    </div>
                  )}

                  <dl className="text-sm divide-y divide-gray-100 [&>div]:py-1.5 [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
                    <div><dt className="text-gray-500">Origen</dt><dd className="font-bold text-right">{seleccionada.viaje?.origen?.nombre ?? "—"}</dd></div>
                    <div><dt className="text-gray-500">Destino</dt><dd className="font-bold text-right">{seleccionada.viaje?.destino?.nombre ?? "—"}</dd></div>
                    <div><dt className="text-gray-500">Próxima parada</dt><dd className="font-bold text-right">{seleccionada.siguienteParada ?? "—"}</dd></div>
                    <div><dt className="text-gray-500">Velocidad</dt><dd className="font-bold">{formatearVelocidad(seleccionada.velocidadKmh)}</dd></div>
                    <div><dt className="text-gray-500">Rumbo</dt><dd className="font-bold">{formatearRumbo(seleccionada.rumboGrados)}</dd></div>
                    {esAdmin && (
                      <div>
                        <dt className="text-gray-500">Jornada actual</dt>
                        <dd className="font-bold text-right">
                          {jornadaDeSeleccionada
                            ? `#${jornadaDeSeleccionada.id} · ${jornadaDeSeleccionada.chofer_nombre ?? "chofer"}`
                            : "Sin jornada activa"}
                        </dd>
                      </div>
                    )}
                    {seleccionada.viaje && (
                      <div>
                        <dt className="text-gray-500">Recorrido actual</dt>
                        <dd className="font-bold">#{seleccionada.viaje.recorridoId}</dd>
                      </div>
                    )}
                  </dl>

                  {/* Paradas del viaje en orden direccional */}
                  {seleccionada.viaje && paradasSel.length > 0 && (
                    <div className="border-t border-gray-100 pt-2 max-h-48 overflow-y-auto">
                      {paradasEnOrdenDeViaje(paradasSel, seleccionada.viaje.direccion).map((p) => {
                        const alcanzada = alcanzadasSel.has(p.id);
                        const esSig = seleccionada.siguienteId === p.id;
                        return (
                          <div key={p.id} className="flex items-center gap-2 py-1 text-sm">
                            <span className={`w-5 text-center font-black ${esSig ? "text-blue-600" : alcanzada ? "text-green-600" : "text-gray-300"}`}>
                              {esSig ? "●" : alcanzada ? "✓" : "○"}
                            </span>
                            <span className={esSig ? "font-black text-blue-700" : alcanzada ? "text-gray-400" : "text-gray-700"}>
                              {p.nombre}
                            </span>
                            {esSig && <span className="text-[10px] font-black text-blue-600 ml-auto">PRÓXIMA</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </aside>
          </section>


          {/* FILTROS + TABLA DE UNIDADES */}
          <section className="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 p-3 border-b border-gray-100">
              <select
                value={filtros.rutaId ?? ""}
                onChange={(e) => setFiltros({ ...filtros, rutaId: e.target.value ? Number(e.target.value) : null })}
                className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm font-semibold"
              >
                <option value="">Todas las rutas</option>
                {rutas.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>

              <select
                value={filtros.estado ?? ""}
                onChange={(e) => setFiltros({ ...filtros, estado: e.target.value || null })}
                className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm font-semibold"
              >
                <option value="">Todos los estados</option>
                {ESTADOS_FILTRO_UNIDAD.map((clave) => (
                  <option key={clave} value={clave}>{ESTADOS_UI[clave].texto}</option>
                ))}
              </select>

              <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-600">
                <input
                  type="checkbox"
                  checked={filtros.soloEnVivo}
                  onChange={(e) => setFiltros({ ...filtros, soloEnVivo: e.target.checked })}
                />
                Solo GPS en vivo
              </label>

              <label className="flex items-center gap-1.5 text-sm font-semibold text-gray-600">
                <input
                  type="checkbox"
                  checked={filtros.soloIncidentes}
                  onChange={(e) => setFiltros({ ...filtros, soloIncidentes: e.target.checked })}
                />
                Con incidente
              </label>

              <span className="ml-auto text-xs text-gray-400 font-semibold">
                {unidadesFiltradas.length} de {unidades.length} unidades
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-100">
                    <th className="px-4 py-2.5">Unidad</th>
                    <th className="px-4 py-2.5">Ruta</th>
                    <th className="px-4 py-2.5">Estado</th>
                    <th className="px-4 py-2.5">Dirección</th>
                    <th className="px-4 py-2.5">Velocidad</th>
                    <th className="px-4 py-2.5">Próxima parada</th>
                    <th className="px-4 py-2.5">Última actualización</th>
                  </tr>
                </thead>
                <tbody>
                  {unidadesFiltradas.length === 0 && (
                    <tr><td colSpan={7} className="px-4 py-6 text-center text-gray-400">Sin unidades con esos filtros.</td></tr>
                  )}
                  {unidadesFiltradas.map((u) => {
                    const vista = estadoVisibleUnidad(u, ahoraLento);
                    return (
                      <tr
                        key={u.id}
                        onClick={() => setUnidadSel(u.id)}
                        className={`border-b border-gray-50 cursor-pointer hover:bg-blue-50/60 ${unidadSel === u.id ? "bg-blue-50" : ""}`}
                      >
                        <td className="px-4 py-2.5 font-bold text-gray-900">
                          {u.incidente ? "⚠️ " : ""}{u.nombre}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: u.rutaColor || "#208AEF" }} />
                            {u.rutaNombre}
                          </span>
                        </td>
                        <td className="px-4 py-2.5"><ChipEstado clave={vista.clave} /></td>
                        <td className="px-4 py-2.5"><DireccionBadge direccion={u.viaje?.direccion} /></td>
                        <td className="px-4 py-2.5">{formatearVelocidad(u.velocidadKmh)}</td>
                        <td className="px-4 py-2.5">{u.siguienteParada ?? "—"}</td>
                        <td className={`px-4 py-2.5 font-semibold ${vista.obsoleta ? "text-red-600" : "text-green-700"}`}>
                          {formatearHace(vista.segundosDesde)}
                          {vista.obsoleta && " · no en vivo"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      )}


      {/* ════════ PESTAÑA JORNADAS (admin) ════════ */}
      {pestana === "jornadas" && esAdmin && (
        <main className="p-4 md:p-6 max-w-[1200px] mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-black text-gray-900">Jornadas</h2>
            <select
              value={filtroJornadas}
              onChange={(e) => setFiltroJornadas(e.target.value)}
              className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm font-semibold"
            >
              <option value="">Todas</option>
              <option value="activa">Activas</option>
              <option value="finalizada">Finalizadas</option>
            </select>
            <button
              onClick={cargarSupervision}
              className="ml-auto text-sm font-bold text-blue-700 hover:underline"
            >
              ↻ Actualizar
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-100">
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Chofer</th>
                  <th className="px-4 py-2.5">Unidad</th>
                  <th className="px-4 py-2.5">Ruta</th>
                  <th className="px-4 py-2.5">Inicio</th>
                  <th className="px-4 py-2.5">Fin</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5">Recorridos</th>
                </tr>
              </thead>
              <tbody>
                {jornadas.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-6 text-center text-gray-400">Sin jornadas registradas.</td></tr>
                )}
                {jornadas.map((j) => (
                  <tr key={j.id} className="border-b border-gray-50 hover:bg-blue-50/50">
                    <td className="px-4 py-2.5 font-bold">#{j.id}</td>
                    <td className="px-4 py-2.5">{j.chofer_nombre ?? "—"}</td>
                    <td className="px-4 py-2.5">{j.unidad_nombre}</td>
                    <td className="px-4 py-2.5">{j.ruta_nombre}</td>
                    <td className="px-4 py-2.5">{fechaCorta(j.inicio)}</td>
                    <td className="px-4 py-2.5">{fechaCorta(j.fin)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${j.estado === "activa" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {j.estado.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        onClick={() => { setFiltroRecorridosJornada(j.id); setPestana("recorridos"); }}
                        className="font-bold text-blue-700 hover:underline"
                      >
                        {j.total_recorridos} ver →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </main>
      )}


      {/* ════════ PESTAÑA RECORRIDOS (admin) ════════ */}
      {pestana === "recorridos" && esAdmin && (
        <main className="p-4 md:p-6 max-w-[1300px] mx-auto space-y-4">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-black text-gray-900">Recorridos</h2>
            {filtroRecorridosJornada && (
              <button
                onClick={() => setFiltroRecorridosJornada(null)}
                className="text-sm font-bold bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full"
              >
                Jornada #{filtroRecorridosJornada} ✕
              </button>
            )}
            <button
              onClick={cargarSupervision}
              className="ml-auto text-sm font-bold text-blue-700 hover:underline"
            >
              ↻ Actualizar
            </button>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-100">
                  <th className="px-4 py-2.5">#</th>
                  <th className="px-4 py-2.5">Jornada</th>
                  <th className="px-4 py-2.5">Unidad</th>
                  <th className="px-4 py-2.5">Chofer</th>
                  <th className="px-4 py-2.5">Dirección</th>
                  <th className="px-4 py-2.5">Origen → Destino</th>
                  <th className="px-4 py-2.5">Programada</th>
                  <th className="px-4 py-2.5">Inicio real</th>
                  <th className="px-4 py-2.5">Llegada</th>
                  <th className="px-4 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody>
                {recorridos.length === 0 && (
                  <tr><td colSpan={10} className="px-4 py-6 text-center text-gray-400">Sin recorridos.</td></tr>
                )}
                {recorridos.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 hover:bg-blue-50/50">
                    <td className="px-4 py-2.5 font-bold">#{r.id}</td>
                    <td className="px-4 py-2.5">{r.jornada_id ? `#${r.jornada_id}` : "—"}</td>
                    <td className="px-4 py-2.5">{r.unidad_nombre}</td>
                    <td className="px-4 py-2.5">{r.chofer_nombre ?? "—"}</td>
                    <td className="px-4 py-2.5"><DireccionBadge direccion={r.direccion} /></td>
                    <td className="px-4 py-2.5 font-semibold">
                      {(r.origen_nombre ?? "—") + " → " + (r.destino_nombre ?? "—")}
                    </td>
                    <td className="px-4 py-2.5">{fechaCorta(r.hora_programada_salida)}</td>
                    <td className="px-4 py-2.5">{fechaCorta(r.hora_inicio_real)}</td>
                    <td className="px-4 py-2.5">{fechaCorta(r.hora_llegada_destino)}</td>
                    <td className="px-4 py-2.5"><ChipEstado clave={r.estado} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </main>
      )}

    </div>
  );
}
