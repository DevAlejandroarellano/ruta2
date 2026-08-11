// frontend/src/configuracion/tarifas.js
//
// Fuente única de las tarifas por tipo de usuario.
// Usado por MapView (selector de tarifa) y Rutas (detalle de ruta).

import { FaUserGraduate, FaUserFriends, FaUserClock } from "react-icons/fa";

export const TARIFAS = [
  { id: "estudiante",  tipoUsuario: "estudiante",   nombre: "Estudiante",   precio: 7,  icon: FaUserGraduate, estilos: "bg-blue-600 text-white border-blue-600 shadow-blue-600/30"   },
  { id: "general",     tipoUsuario: "general",      nombre: "General",      precio: 14, icon: FaUserFriends,  estilos: "bg-emerald-600 text-white border-emerald-600 shadow-emerald-600/30" },
  { id: "adultoMayor", tipoUsuario: "adulto_mayor", nombre: "Adulto Mayor", precio: 7,  icon: FaUserClock,    estilos: "bg-amber-500 text-white border-amber-500 shadow-amber-500/30"  },
];
