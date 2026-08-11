// frontend/src/components/Informacion.jsx
import { Link } from "react-router-dom";
import {
  FaUsers,
  FaDollarSign,
  FaLeaf,
  FaShieldAlt,
  FaMapMarkedAlt,
  FaRoute,
  FaCity,
  FaSatelliteDish,
  FaSignInAlt,
  FaMapMarkerAlt,
  FaUserGraduate,
  FaUserFriends,
  FaUserClock,
} from "react-icons/fa";
import camion from "../assets/camionsitoutd.webp";

const ESTILOS_COLOR = {
  blue: "bg-blue-100 text-blue-600",
  emerald: "bg-emerald-100 text-emerald-600",
  amber: "bg-amber-100 text-amber-600",
};

const ESTADISTICAS = [
  { icon: FaRoute, valor: "10+", etiqueta: "Rutas activas", color: "blue" },
  { icon: FaSatelliteDish, valor: "Tiempo real", etiqueta: "Monitoreo GPS", color: "emerald" },
  { icon: FaDollarSign, valor: "$7 - $14", etiqueta: "Tarifas accesibles", color: "amber" },
  { icon: FaCity, valor: "100%", etiqueta: "Cobertura urbana", color: "blue" },
];

const BENEFICIOS = [
  {
    icon: FaUsers,
    color: "blue",
    titulo: "Facilita el acceso a la escuela",
    texto: "Permite que los estudiantes lleguen a sus clases de forma segura, puntual y sin depender de transporte privado.",
  },
  {
    icon: FaDollarSign,
    color: "blue",
    titulo: "Apoya la vida estudiantil",
    texto: "Ayuda a trasladarse entre la escuela, casa, bibliotecas y actividades académicas o extracurriculares.",
  },
  {
    icon: FaLeaf,
    color: "emerald",
    titulo: "Reduce gastos",
    texto: "Es una opción económica para estudiantes que necesitan transportarse diariamente sin gastar demasiado.",
  },
  {
    icon: FaShieldAlt,
    color: "amber",
    titulo: "Mejora la movilidad diaria",
    texto: "Permite moverse fácilmente por la ciudad sin preocuparse por tráfico, estacionamiento o largas distancias.",
  },
];

const TARIFAS = [
  {
    icon: FaUserGraduate,
    color: "blue",
    nombre: "Estudiante",
    precio: 7,
    texto: "Para alumnos de nivel básico, medio y superior con credencial vigente.",
  },
  {
    icon: FaUserFriends,
    color: "emerald",
    nombre: "General",
    precio: 14,
    texto: "Tarifa estándar para el público en general en cualquier ruta urbana.",
  },
  {
    icon: FaUserClock,
    color: "amber",
    nombre: "Adulto Mayor",
    precio: 7,
    texto: "Tarifa preferencial para personas de la tercera edad, todo el día.",
  },
];

const PASOS = [
  {
    numero: "1",
    icon: FaSignInAlt,
    titulo: "Inicia sesión",
    texto: "Entra con tu correo o con Google en cuestión de segundos.",
  },
  {
    numero: "2",
    icon: FaMapMarkerAlt,
    titulo: "Elige tu ruta",
    texto: "Consulta líneas, paradas, horarios y tarifas disponibles.",
  },
  {
    numero: "3",
    icon: FaSatelliteDish,
    titulo: "Sigue tu camión",
    texto: "Ve la ubicación en vivo de la unidad y planea tu salida.",
  },
];

export default function Informacion() {
  return (
    <div className="w-full bg-white">

      {/* HERO */}
      <section className="bg-gradient-to-b from-blue-50/60 to-white">
        <div className="max-w-7xl mx-auto px-4 md:px-10 lg:px-16 py-12 lg:py-20">
          <div className="flex flex-col lg:flex-row items-center gap-10 lg:gap-16">

            <div className="w-full lg:w-1/2 flex flex-col text-left space-y-6 md:space-y-7">
              <span className="inline-flex items-center gap-2 text-blue-700 bg-blue-100 px-4 py-1.5 rounded-full text-xs md:text-sm font-bold uppercase tracking-widest w-fit">
                Información del proyecto
              </span>

              <h2 className="text-4xl md:text-6xl lg:text-7xl font-extrabold text-gray-900 leading-[1.05]">
                Moverte por <span className="text-blue-600">Durango</span> es más fácil
              </h2>

              <p className="text-lg md:text-xl text-gray-700 max-w-xl leading-relaxed">
                Encuentra rutas, horarios y costos del transporte público en Durango, rápido y sin complicaciones. ¡Tu viaje comienza aquí!
              </p>

              <Link
                to="/rutas"
                className="inline-flex items-center gap-3 w-fit bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg md:text-xl px-6 md:px-8 py-3.5 md:py-4 rounded-2xl shadow-lg shadow-blue-600/20 transition"
              >
                <FaMapMarkedAlt size={22} /> Ver el mapa en vivo
              </Link>
            </div>

            <div className="w-full lg:w-1/2 flex justify-center items-center">
              <img
                src={camion}
                alt="Camión Rutas DGO"
                className="w-full max-w-sm sm:max-w-md lg:max-w-full h-auto object-cover rounded-3xl shadow-2xl border border-gray-100"
              />
            </div>

          </div>
        </div>
      </section>

      {/* ESTADÍSTICAS */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 lg:px-16 -mt-8 lg:-mt-12 relative z-10 pb-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {ESTADISTICAS.map(({ icon: Icono, valor, etiqueta, color }, i) => (
            <div
              key={i}
              className="bg-white border border-gray-100 rounded-2xl shadow-lg p-5 md:p-6 flex flex-col gap-3"
            >
              <span className={`w-11 h-11 md:w-12 md:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${ESTILOS_COLOR[color]}`}>
                <Icono size={20} />
              </span>
              <div>
                <p className="text-xl md:text-2xl font-black text-gray-900 leading-tight">{valor}</p>
                <p className="text-sm text-gray-500">{etiqueta}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* BENEFICIOS */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 lg:px-16 py-14 lg:py-20">
        <div className="text-center max-w-3xl mx-auto mb-10 lg:mb-14 space-y-3">
          <h3 className="text-3xl md:text-4xl lg:text-5xl font-extrabold text-gray-900 leading-tight">
            ¿Por qué el transporte público es importante para los estudiantes en Durango?
          </h3>
        </div>

        <div className="grid sm:grid-cols-2 gap-5 md:gap-6">
          {BENEFICIOS.map(({ icon: Icono, color, titulo, texto }, i) => (
            <div
              key={i}
              className="bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-lg transition-shadow p-6 md:p-7 flex items-start gap-4 md:gap-5"
            >
              <span className={`p-3 rounded-xl flex-shrink-0 ${ESTILOS_COLOR[color]}`}>
                <Icono size={22} />
              </span>
              <div>
                <h4 className="font-bold text-lg md:text-xl text-gray-800 mb-1.5">{titulo}</h4>
                <p className="text-gray-600 text-base leading-relaxed">{texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TARIFAS */}
      <section className="bg-gray-50 py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 md:px-10 lg:px-16">
          <div className="text-center max-w-2xl mx-auto mb-10 lg:mb-14 space-y-3">
            <h3 className="text-3xl md:text-4xl font-extrabold text-gray-900">Tarifas del transporte</h3>
            <p className="text-base md:text-lg text-gray-600">
              Elige tu tipo de tarifa directamente desde el mapa en vivo al consultar tu ruta.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-5 md:gap-6">
            {TARIFAS.map(({ icon: Icono, color, nombre, precio, texto }, i) => (
              <div
                key={i}
                className="bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-lg transition-shadow p-6 md:p-7 flex flex-col gap-4"
              >
                <span className={`w-12 h-12 rounded-xl flex items-center justify-center ${ESTILOS_COLOR[color]}`}>
                  <Icono size={22} />
                </span>
                <div>
                  <h4 className="font-bold text-lg md:text-xl text-gray-800">{nombre}</h4>
                  <p className="text-3xl md:text-4xl font-black text-gray-900 mt-1">
                    ${precio}.00 <small className="text-sm font-semibold text-gray-400">MXN</small>
                  </p>
                </div>
                <p className="text-gray-600 text-sm md:text-base leading-relaxed">{texto}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section className="max-w-7xl mx-auto px-4 md:px-10 lg:px-16 py-14 lg:py-20">
        <div className="text-center max-w-2xl mx-auto mb-10 lg:mb-14 space-y-3">
          <h3 className="text-3xl md:text-4xl font-extrabold text-gray-900">¿Cómo funciona?</h3>
          <p className="text-base md:text-lg text-gray-600">
            Tres pasos para llegar a tu destino sin complicaciones.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-6 md:gap-8">
          {PASOS.map(({ numero, icon: Icono, titulo, texto }, i) => (
            <div key={i} className="relative bg-white border border-gray-100 rounded-2xl shadow-sm p-6 md:p-7 pt-10">
              <span className="absolute -top-5 left-6 w-10 h-10 rounded-full bg-blue-600 text-white font-black flex items-center justify-center shadow-lg shadow-blue-600/30">
                {numero}
              </span>
              <Icono className="text-blue-600 mb-3" size={26} />
              <h4 className="font-bold text-lg md:text-xl text-gray-800 mb-1.5">{titulo}</h4>
              <p className="text-gray-600 text-base leading-relaxed">{texto}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="px-4 md:px-10 lg:px-16 pb-14 lg:pb-20">
        <div className="max-w-7xl mx-auto bg-blue-600 rounded-3xl px-8 md:px-14 py-10 md:py-14 flex flex-col md:flex-row items-center justify-between gap-6 text-white shadow-xl shadow-blue-600/20">
          <div className="text-center md:text-left">
            <h4 className="text-2xl md:text-3xl font-extrabold">¿Listo para tu viaje?</h4>
            <p className="text-blue-100 mt-1 md:text-lg">Consulta el mapa en vivo y llega a tiempo.</p>
          </div>
          <Link
            to="/rutas"
            className="inline-flex items-center gap-2 bg-white text-blue-700 font-bold px-6 md:px-8 py-3.5 md:py-4 rounded-2xl shadow-md hover:bg-blue-50 transition flex-shrink-0"
          >
            <FaMapMarkedAlt /> Ir al mapa
          </Link>
        </div>
      </section>

    </div>
  );
}
