// frontend/src/components/Rutas.jsx
//
// Pantalla "Detalle de ruta": nombre, color, paradas, tarifa y
// disponibilidad de unidad, con datos reales del backend.

import { useEffect, useState } from "react";
import { FaSpinner, FaInfoCircle } from "react-icons/fa";

import { obtenerRutas, obtenerParadasDeRuta, obtenerUnidades } from "../servicios/rutas.servicio";
import { normalizarEstadoUnidad } from "../utils/estadoUnidad";
import RouteCard from "./RouteCard";

export default function Rutas() {
  const [rutas,     setRutas]     = useState([]);
  const [unidades,  setUnidades]  = useState([]);
  const [cargando,  setCargando]  = useState(true);
  const [error,     setError]     = useState(null);
  const [rutaAbiertaId, setRutaAbiertaId] = useState(null);

  useEffect(() => {
    async function cargarDatos() {
      try {
        setCargando(true);
        setError(null);

        const rutasData = await obtenerRutas();
        const rutasConParadas = await Promise.all(
          rutasData.map(async (ruta) => {
            const paradas = await obtenerParadasDeRuta(ruta.id);
            return { ...ruta, paradas };
          })
        );
        setRutas(rutasConParadas);

        const unidadesData = await obtenerUnidades();
        setUnidades(unidadesData);
      } catch (err) {
        console.error(err);
        setError("No se pudo cargar la información de las rutas.");
      } finally {
        setCargando(false);
      }
    }

    cargarDatos();
  }, []);

  const toggleRuta = (id) => {
    setRutaAbiertaId((actual) => (actual === id ? null : id));
  };

  const hayUnidadDisponible = (rutaId) =>
    unidades.some(
      (unidad) =>
        unidad.ruta_id === rutaId &&
        normalizarEstadoUnidad(unidad.estado) === "en_servicio"
    );

  return (
    <div className="space-y-4">
      <h3 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight">
        Detalles de rutas
      </h3>

      {cargando && (
        <div className="flex items-center justify-center py-8 gap-2 text-base text-gray-500">
          <FaSpinner className="animate-spin text-blue-600" />
          Cargando rutas...
        </div>
      )}

      {!cargando && error && (
        <div className="text-sm text-red-600 bg-red-50 p-3 rounded-lg flex items-center gap-2">
          <FaInfoCircle /> {error}
        </div>
      )}

      {!cargando && !error && rutas.length === 0 && (
        <div className="text-sm text-gray-400 bg-gray-50 p-4 rounded-lg text-center">
          Aún no hay rutas registradas.
        </div>
      )}

      {!cargando && !error && rutas.length > 0 && (
        <div className="space-y-3 md:space-y-4">
          {rutas.map((ruta) => (
            <RouteCard
              key={ruta.id}
              ruta={ruta}
              disponible={hayUnidadDisponible(ruta.id)}
              abierta={rutaAbiertaId === ruta.id}
              onToggle={() => toggleRuta(ruta.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
