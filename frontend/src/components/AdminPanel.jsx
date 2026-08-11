// frontend/src/components/AdminPanel.jsx
//
// Panel de administración (solo rol admin). Separado por completo
// de la experiencia del usuario: gestión de usuarios (roles) y
// asignación de choferes a unidades.

import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../configuracion/firebase";
import {
  FaUsers, FaBus, FaSignOutAlt, FaArrowLeft,
  FaUserShield, FaUserTie, FaUserGraduate, FaSyncAlt,
} from "react-icons/fa";

import {
  listarUsuarios, cambiarRol,
  listarUnidades, asignarChofer,
} from "../servicios/admin.servicio";
import logo from "../assets/LOGO OFICIAL.png";


const ROLES = {
  admin:      { label: "Administrador", icon: FaUserShield,   estilo: "bg-gray-900 text-white" },
  chofer:     { label: "Chofer",        icon: FaUserTie,      estilo: "bg-blue-100 text-blue-700" },
  estudiante: { label: "Estudiante",    icon: FaUserGraduate, estilo: "bg-emerald-100 text-emerald-700" },
};


function Aviso({ aviso }) {
  if (!aviso) return null;
  const ok = aviso.tipo === "ok";
  return (
    <div className={`fixed top-5 right-5 z-[2000] px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${
      ok ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
    }`}>
      {aviso.texto}
    </div>
  );
}


export default function AdminPanel() {
  const navigate = useNavigate();

  const [usuarios, setUsuarios] = useState([]);
  const [unidades, setUnidades] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(null); // id en proceso
  const [aviso, setAviso] = useState(null);


  const mostrarAviso = useCallback((tipo, texto) => {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso(null), 3000);
  }, []);


  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      setError(null);
      const [us, un] = await Promise.all([listarUsuarios(), listarUnidades()]);
      setUsuarios(us);
      setUnidades(un);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);


  const choferes = usuarios.filter(
    (u) => u.rol_usuario === "chofer" || u.rol_usuario === "admin"
  );


  async function onCambiarRol(uid, rol) {
    try {
      setGuardando("u-" + uid);
      await cambiarRol(uid, rol);
      await cargar();
      mostrarAviso("ok", "Rol actualizado");
    } catch (e) {
      mostrarAviso("error", e.message);
    } finally {
      setGuardando(null);
    }
  }

  async function onAsignarChofer(unidadId, choferUid) {
    try {
      setGuardando("un-" + unidadId);
      await asignarChofer(unidadId, choferUid || null);
      await cargar();
      mostrarAviso("ok", "Asignación actualizada");
    } catch (e) {
      mostrarAviso("error", e.message);
    } finally {
      setGuardando(null);
    }
  }

  async function cerrarSesion() {
    await signOut(auth);
  }


  return (
    <div className="min-h-screen bg-gray-100">

      <Aviso aviso={aviso} />

      {/* HEADER */}
      <header className="sticky top-0 z-[1000] bg-gray-900 text-white px-4 md:px-8 py-3 shadow-lg flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img src={logo} alt="RUTAS DGO" className="h-10 w-auto bg-white rounded-md p-1" />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Ruta Durango</p>
            <h1 className="text-lg md:text-2xl font-black leading-none">Panel de administración</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate("/rutas")}
            className="flex items-center gap-2 text-sm font-semibold bg-white/10 hover:bg-white/20 px-3 py-2 rounded-lg transition"
          >
            <FaArrowLeft size={12} /> <span className="hidden sm:inline">Ver mapa</span>
          </button>
          <button
            onClick={cerrarSesion}
            className="flex items-center gap-2 text-sm font-semibold bg-red-600 hover:bg-red-700 px-3 py-2 rounded-lg transition"
          >
            <FaSignOutAlt size={13} /> <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>


      <main className="max-w-6xl mx-auto p-4 md:p-8">

        {cargando ? (
          <div className="flex flex-col items-center justify-center py-32 gap-3 text-gray-500">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p>Cargando panel…</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-32 gap-3">
            <p className="text-red-600 font-semibold">{error}</p>
            <button onClick={cargar} className="bg-blue-600 text-white px-5 py-2 rounded-lg font-semibold">
              Reintentar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* USUARIOS */}
            <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <FaUsers className="text-blue-600" />
                  <h2 className="font-black text-gray-900 text-lg">Usuarios</h2>
                  <span className="text-xs font-bold text-gray-400">({usuarios.length})</span>
                </div>
                <button onClick={cargar} className="text-gray-400 hover:text-blue-600 transition" title="Actualizar">
                  <FaSyncAlt size={14} />
                </button>
              </div>

              <div className="divide-y divide-gray-100 max-h-[70vh] overflow-y-auto">
                {usuarios.map((u) => {
                  const info = ROLES[u.rol_usuario] || ROLES.estudiante;
                  const Icono = info.icon;
                  const enProceso = guardando === "u-" + u.firebase_uid;
                  return (
                    <div key={u.firebase_uid} className="flex items-center gap-3 px-5 py-3">
                      <span className={`flex items-center justify-center w-9 h-9 rounded-full flex-shrink-0 ${info.estilo}`}>
                        <Icono size={14} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-gray-900 text-sm truncate">{u.nombre || "Sin nombre"}</p>
                        <p className="text-xs text-gray-500 truncate">{u.correo}</p>
                      </div>
                      <select
                        value={u.rol_usuario}
                        disabled={enProceso}
                        onChange={(e) => onCambiarRol(u.firebase_uid, e.target.value)}
                        className="text-sm font-semibold border border-gray-200 rounded-lg px-2 py-1.5 bg-white focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      >
                        <option value="estudiante">Estudiante</option>
                        <option value="chofer">Chofer</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </section>


            {/* UNIDADES */}
            <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <FaBus className="text-blue-600" />
                  <h2 className="font-black text-gray-900 text-lg">Unidades</h2>
                  <span className="text-xs font-bold text-gray-400">({unidades.length})</span>
                </div>
                <button onClick={cargar} className="text-gray-400 hover:text-blue-600 transition" title="Actualizar">
                  <FaSyncAlt size={14} />
                </button>
              </div>

              <div className="divide-y divide-gray-100 max-h-[70vh] overflow-y-auto">
                {unidades.map((un) => {
                  const enProceso = guardando === "un-" + un.id;
                  return (
                    <div key={un.id} className="px-5 py-3">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: un.ruta_color || "#2563eb" }} />
                        <p className="font-bold text-gray-900 text-sm">{un.nombre}</p>
                        <span className="text-xs text-gray-400 truncate">· {un.ruta_nombre}</span>
                      </div>
                      <label className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Chofer asignado</label>
                      <select
                        value={un.chofer_uid || ""}
                        disabled={enProceso}
                        onChange={(e) => onAsignarChofer(un.id, e.target.value)}
                        className="mt-1 w-full text-sm font-semibold border border-gray-200 rounded-lg px-2 py-2 bg-white focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      >
                        <option value="">— Sin asignar —</option>
                        {choferes.map((c) => (
                          <option key={c.firebase_uid} value={c.firebase_uid}>
                            {c.nombre || c.correo}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
                {unidades.length === 0 && (
                  <p className="px-5 py-8 text-center text-gray-400 text-sm">No hay unidades registradas.</p>
                )}
              </div>
            </section>

          </div>
        )}

      </main>
    </div>
  );
}
