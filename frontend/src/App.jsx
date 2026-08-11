// frontend/src/App.jsx
//
// Cambios vs versión anterior:
//   - Auth ahora usa onAuthStateChanged (Firebase) en lugar de useState simple.
//     Esto hace que la sesión persista si el usuario recarga la página.
//   - Ruta nueva: /chofer → PanelChofer (protegida, requiere auth).
//   - Ruta nueva: /login → no redirige a /rutas si ya está autenticado.

import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./configuracion/firebase";

import MapView      from "./components/MapView";
import Rutas        from "./components/Rutas";
import Inicio       from "./components/Inicio";
import Informacion  from "./components/Informacion";
import Monitor      from "./components/Monitor";
import AdminPanel   from "./components/AdminPanel";

import { obtenerPerfil } from "./servicios/usuarios.servicio";

import logo from "./assets/LOGO OFICIAL.png";

// ── Navegación principal (estudiante/público) ──────────────────
function Home({ autenticado, rol }) {
  const location   = useLocation();
  const currentPath = location.pathname;

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 w-full">

      {/* HEADER */}
      <header className="sticky top-0 z-[1000] bg-white/95 backdrop-blur-sm border-b border-gray-200 px-4 md:px-8 py-3 md:py-4 shadow-md flex flex-wrap sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <img src={logo} alt="RUTAS DGO" className="h-12 md:h-16 w-auto" />
          <div className="flex flex-col justify-center">
            <span className="text-[10px] md:text-sm text-gray-500 uppercase tracking-widest font-semibold">
              TRÁNSITO · DURANGO
            </span>
            <h1 className="text-2xl md:text-4xl font-black text-gray-900 uppercase tracking-tight leading-none">
              RUTAS DGO
            </h1>
          </div>
        </div>

        <nav className="flex items-center gap-4 md:gap-10 w-full sm:w-auto justify-center sm:justify-self-center border-t sm:border-t-0 pt-2 sm:pt-0 mt-2 sm:mt-0">
          <Link
            to="/rutas"
            className={`text-base md:text-xl font-bold transition pb-1 flex items-center gap-2 ${
              currentPath === "/rutas"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-700 hover:text-blue-600"
            }`}
          >
            Mapa
          </Link>
          <Link
            to="/inicio"
            className={`text-base md:text-xl font-bold transition pb-1 ${
              currentPath === "/inicio"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-700 hover:text-blue-600"
            }`}
          >
            Información
          </Link>

          {(rol === "admin" || rol === "chofer") && (
            <Link
              to="/monitor"
              className="text-base md:text-lg font-bold text-white bg-gray-900 hover:bg-black px-4 py-1.5 rounded-lg transition flex items-center gap-1.5"
            >
              Supervisión
            </Link>
          )}
        </nav>

        <div className="hidden sm:block" />
      </header>

      <main className="w-full flex-1 pt-2">
        <Routes>
          <Route
            path="/inicio"
            element={autenticado ? <Informacion /> : <Navigate to="/login" />}
          />
          <Route
            path="/rutas"
            element={
              autenticado ? (
                <div className="flex flex-col gap-6 md:gap-8 p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full">
                  <div className="space-y-1">
                    <h2 className="text-3xl md:text-5xl font-extrabold text-gray-900 leading-tight">
                      Mapa en vivo
                    </h2>
                    <p className="text-base md:text-lg text-gray-600">
                      Ubica tu camión, revisa horarios y elige la mejor ruta para llegar a tu destino.
                    </p>
                  </div>
                  <MapView />
                  <Rutas />
                </div>
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="*"
            element={<Navigate to={autenticado ? "/rutas" : "/login"} />}
          />
        </Routes>
      </main>
    </div>
  );
}

// ── Root ───────────────────────────────────────────────────────
export default function App() {
  const [autenticado,    setAutenticado]    = useState(false);
  const [rol,             setRol]            = useState(null);
  const [verificandoAuth, setVerificandoAuth] = useState(true);

  // Escuchar cambios de sesión Firebase (persiste al recargar)
  useEffect(() => {
    const cancelar = onAuthStateChanged(auth, async (usuario) => {
      if (usuario) {
        setAutenticado(true);
        try {
          const perfil = await obtenerPerfil();
          setRol(perfil?.rol_usuario || "estudiante");
        } catch {
          setRol("estudiante");
        }
      } else {
        setAutenticado(false);
        setRol(null);
      }
      setVerificandoAuth(false);
    });
    return cancelar;
  }, []);

  // Mientras Firebase verifica la sesión: pantalla de carga mínima
  if (verificandoAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // A dónde va cada quien por defecto
  const inicioPorRol =
    rol === "admin" || rol === "chofer" ? "/monitor" : "/rutas";

  return (
    <Router>
      <Routes>
        {/* Login público */}
        <Route
          path="/login"
          element={
            autenticado
              ? <Navigate to={inicioPorRol} />
              : <Inicio setAutenticado={setAutenticado} />
          }
        />

        {/* Panel de administración — solo admin */}
        <Route
          path="/admin"
          element={
            autenticado && rol === "admin"
              ? <AdminPanel />
              : <Navigate to={autenticado ? "/rutas" : "/login"} />
          }
        />

        {/* Panel de supervisión — chofer (solo lectura) y admin.
            El PanelChofer web que ENVIABA GPS fue retirado en la
            Fase 6: la app móvil del chofer es la única fuente de
            GPS de una unidad (decisión aprobada); la web supervisa. */}
        <Route
          path="/monitor"
          element={
            autenticado && (rol === "chofer" || rol === "admin")
              ? <Monitor rol={rol} />
              : <Navigate to={autenticado ? "/rutas" : "/login"} />
          }
        />

        {/* Compatibilidad: la vieja ruta /chofer redirige al monitor */}
        <Route path="/chofer" element={<Navigate to="/monitor" />} />

        {/* Resto de la app (mapa, información) para usuarios */}
        <Route path="/*" element={<Home autenticado={autenticado} rol={rol} />} />
      </Routes>
    </Router>
  );
}
