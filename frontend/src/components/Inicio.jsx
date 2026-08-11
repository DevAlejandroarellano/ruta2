// frontend/src/components/Inicio.jsx


import {
  useState
} from "react";


import {
  useNavigate
} from "react-router-dom";



import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  sendPasswordResetEmail,
} from "firebase/auth";



import {
  auth,
  googleProvider,
} from "../configuracion/firebase";



import {
  API_URL,
} from "../configuracion/api";



import fondo from "../assets/fondo.png";





export default function Inicio({
  setAutenticado
}) {



  const [
    activeTab,
    setActiveTab
  ] = useState("login");



  const [
    email,
    setEmail
  ] = useState("");



  const [
    password,
    setPassword
  ] = useState("");



  const [
    name,
    setName
  ] = useState("");



  const [
    mensaje,
    setMensaje
  ] = useState("");



  const [
    tipoMensaje,
    setTipoMensaje
  ] = useState("");



  const [
    cargando,
    setCargando
  ] = useState(false);



  const navigate =
    useNavigate();






  // =========================================================
  // CONTROL DE MENSAJES
  // =========================================================


  const limpiarMensaje = () => {

    setMensaje("");

    setTipoMensaje("");

  };





  const mostrarError = (
    texto
  ) => {

    setMensaje(
      texto
    );

    setTipoMensaje(
      "error"
    );

  };





  const mostrarExito = (
    texto
  ) => {

    setMensaje(
      texto
    );

    setTipoMensaje(
      "exito"
    );

  };







  // =========================================================
  // ERRORES FIREBASE
  // =========================================================


  const obtenerMensajeError = (
    error
  ) => {


    console.error(
      "Error de autenticación:",
      error
    );



    switch(
      error.code
    ){


      case "auth/invalid-email":

        return "El correo electrónico no es válido.";



      case "auth/invalid-credential":

        return "Correo o contraseña incorrectos.";



      case "auth/email-already-in-use":

        return "Ya existe una cuenta registrada con este correo.";



      case "auth/weak-password":

        return "La contraseña es demasiado débil.";



      case "auth/user-disabled":

        return "Esta cuenta fue deshabilitada.";



      case "auth/popup-closed-by-user":

        return "Se cerró la ventana de Google antes de terminar.";



      case "auth/popup-blocked":

        return "El navegador bloqueó la ventana de Google.";



      case "auth/network-request-failed":

        return "No fue posible conectarse. Revisa tu conexión.";



      case "auth/missing-password":

        return "Debes escribir una contraseña.";



      default:

        return (
          error.message ||
          "Ocurrió un error durante la autenticación."
        );

    }


  };









  // =========================================================
  // FIREBASE -> BACKEND
  // Sincronización con PostgreSQL
  // =========================================================


  const sincronizarUsuarioBackend =
    async (
      usuarioFirebase
    ) => {


      const token =
        await usuarioFirebase.getIdToken(
          true
        );



      const respuesta =
        await fetch(
          `${API_URL}/usuarios/perfil`,
          {


            method:
              "GET",


            headers:
            {

              Authorization:
                `Bearer ${token}`

            }


          }
        );



      const datos =
        await respuesta.json();




      if(
        !respuesta.ok
      ){

        throw new Error(
          datos.mensaje ||
          "No fue posible sincronizar usuario."
        );

      }




      return datos;


    };









  // =========================================================
  // COMPLETAR LOGIN
  // =========================================================


  const completarInicioSesion =
    async (
      usuarioFirebase
    ) => {



      await sincronizarUsuarioBackend(
        usuarioFirebase
      );



      setAutenticado(
        true
      );



      navigate(
        "/rutas"
      );


    };
  // =========================================================
  // LOGIN CON CORREO Y CONTRASEÑA
  // =========================================================


  const handleLogin =
    async (
      e
    ) => {


      e.preventDefault();


      limpiarMensaje();


      setCargando(
        true
      );



      try {


        const credencial =
          await signInWithEmailAndPassword(
            auth,
            email.trim(),
            password
          );



        await completarInicioSesion(
          credencial.user
        );



      } catch(error) {


        mostrarError(
          obtenerMensajeError(
            error
          )
        );



      } finally {


        setCargando(
          false
        );


      }


    };









  // =========================================================
  // REGISTRO DE USUARIO
  // =========================================================


  const handleRegister =
    async (
      e
    ) => {


      e.preventDefault();


      limpiarMensaje();


      setCargando(
        true
      );



      try {


        const nombreLimpio =
          name.trim();



        if(
          !nombreLimpio
        ){

          mostrarError(
            "Debes escribir tu nombre completo."
          );


          return;

        }




        const credencial =
          await createUserWithEmailAndPassword(
            auth,
            email.trim(),
            password
          );





        await updateProfile(
          credencial.user,
          {

            displayName:
              nombreLimpio

          }
        );





        await completarInicioSesion(
          credencial.user
        );



      } catch(error) {


        mostrarError(
          obtenerMensajeError(
            error
          )
        );



      } finally {


        setCargando(
          false
        );


      }


    };









  // =========================================================
  // LOGIN CON GOOGLE
  // =========================================================


  const handleGoogleLogin =
    async () => {


      limpiarMensaje();


      setCargando(
        true
      );



      try {


        const credencial =
          await signInWithPopup(
            auth,
            googleProvider
          );




        await completarInicioSesion(
          credencial.user
        );



      } catch(error) {


        mostrarError(
          obtenerMensajeError(
            error
          )
        );



      } finally {


        setCargando(
          false
        );


      }


    };









  // =========================================================
  // RECUPERAR CONTRASEÑA
  // =========================================================


  const handleRecuperarPassword =
    async (
      e
    ) => {


      e.preventDefault();



      limpiarMensaje();




      if(
        !email.trim()
      ){


        mostrarError(
          "Escribe primero tu correo electrónico."
        );


        return;


      }




      setCargando(
        true
      );



      try {


        await sendPasswordResetEmail(
          auth,
          email.trim()
        );




        mostrarExito(
          "Te enviamos un correo para restablecer tu contraseña."
        );



      } catch(error) {


        mostrarError(
          obtenerMensajeError(
            error
          )
        );



      } finally {


        setCargando(
          false
        );


      }


    };









  // =========================================================
  // CAMBIAR LOGIN / REGISTRO
  // =========================================================


  const cambiarTab =
    (
      tab
    ) => {


      setActiveTab(
        tab
      );



      setEmail(
        ""
      );



      setPassword(
        ""
      );



      setName(
        ""
      );



      limpiarMensaje();


    };
    return (

      <div
        className="w-full min-h-screen flex flex-col lg:flex-row"
  
        style={{
  
          backgroundImage:
            `url(${fondo})`,
  
          backgroundSize:
            "cover",
  
          backgroundPosition:
            "center",
  
        }}
  
      >
  
  
        {/* =====================================================
            PANEL IZQUIERDO
        ====================================================== */}
  
  
        <div
          className="
            flex-1
            flex
            flex-col
            justify-center
            px-6
            sm:px-10
            md:px-16
            py-12
            lg:py-0
            bg-white/40
            backdrop-blur-[2px]
          "
        >
  
  
          <h1
            className="
              text-4xl
              sm:text-5xl
              md:text-6xl
              lg:text-8xl
              font-bold
              mb-6
              leading-tight
              text-gray-900
            "
          >
  
            Encuentra la
            <br />
  
  
            <span className="text-blue-600">
  
              ruta
  
            </span>
  
  
            {" "}
            perfecta
            <br />
  
  
            hacia tu
            <br />
  
  
            destino.
  
  
          </h1>
  
  
  
  
          <p
            className="
              text-gray-700
              text-base
              sm:text-lg
              md:text-xl
              max-w-md
              leading-relaxed
            "
          >
  
            Consulta rutas, paradas y la ubicación
            de unidades del transporte público en
            Durango mediante un mapa interactivo.
  
  
          </p>
  
  
  
        </div>
  
  
  
  
  
  
  
  
        {/* =====================================================
            PANEL LOGIN
        ====================================================== */}
  
  
        <div
          className="
            flex-1
            flex
            items-center
            justify-center
            px-4
            sm:px-6
            md:px-10
            py-8
            lg:py-0
          "
        >
  
  
  
          <div
            className="
              bg-white
              p-8
              sm:p-10
              md:p-16
              rounded-2xl
              shadow-2xl
              max-w-2xl
              w-full
              text-center
            "
          >
  
  
  
  
  
            {/* TABS */}
  
            <div
              className="
                flex
                justify-center
                mb-6
                border-b-2
                border-gray-200
              "
            >
  
  
              <button
                type="button"
  
                disabled={cargando}
  
                onClick={() =>
                  cambiarTab("login")
                }
  
                className={`
                  px-4
                  sm:px-6
                  py-3
                  text-lg
                  sm:text-xl
                  font-semibold
                  transition
  
                  ${
                    activeTab === "login"
  
                    ? 
                    "border-b-4 border-blue-500 text-blue-500"
  
                    :
  
                    "text-gray-500 hover:text-gray-700"
  
                  }
  
                `}
              >
  
                Iniciar sesión
  
  
              </button>
  
  
  
  
  
  
              <button
                type="button"
  
                disabled={cargando}
  
                onClick={() =>
                  cambiarTab("register")
                }
  
                className={`
                  px-4
                  sm:px-6
                  py-3
                  text-lg
                  sm:text-xl
                  font-semibold
                  transition
  
                  ${
                    activeTab === "register"
  
                    ?
  
                    "border-b-4 border-blue-500 text-blue-500"
  
                    :
  
                    "text-gray-500 hover:text-gray-700"
  
                  }
  
                `}
              >
  
                Registrarse
  
  
              </button>
  
  
            </div>
  
  
  
  
  
  
  
  
            {/* MENSAJES */}
  
            {
              mensaje && (
  
                <div
  
                  aria-live="polite"
  
                  className={`
                    mb-5
                    px-4
                    py-3
                    rounded-lg
                    text-sm
                    sm:text-base
  
                    ${
                      tipoMensaje === "error"
  
                      ?
  
                      "bg-red-50 text-red-700 border border-red-200"
  
                      :
  
                      "bg-green-50 text-green-700 border border-green-200"
  
                    }
  
                  `}
                >
  
                  {mensaje}
  
  
                </div>
  
              )
  
            }
  
  
  
  
  
  
  
  
  
            {/* =====================================================
                LOGIN
            ====================================================== */}
  
  
            {
              activeTab === "login"
  
              ?
  
              (
  
                <form
  
                  onSubmit={handleLogin}
  
                  className="space-y-4"
  
                >
  
  
  
                  <input
  
                    type="email"
  
                    value={email}
  
                    onChange={(e)=>
                      setEmail(e.target.value)
                    }
  
                    placeholder="correo@ejemplo.com"
  
                    autoComplete="email"
  
                    disabled={cargando}
  
                    required
  
  
                    className="
                      mt-1
                      w-full
                      px-6
                      py-4
                      border
                      rounded-lg
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-500
                      text-lg
                    "
  
                  />
  
  
  
  
  
                  <input
  
                    type="password"
  
                    value={password}
  
                    onChange={(e)=>
                      setPassword(e.target.value)
                    }
  
  
                    placeholder="******"
  
  
                    autoComplete="current-password"
  
  
                    disabled={cargando}
  
  
                    required
  
  
  
                    className="
                      mt-1
                      w-full
                      px-6
                      py-4
                      border
                      rounded-lg
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-500
                      text-lg
                    "
  
                  />
  
  
  
  
  
  
  
                  <div
                    className="
                      flex
                      justify-between
                      text-sm
                      text-gray-600
                    "
                  >
  
  
                    <label>
  
  
                      <input
  
                        type="checkbox"
  
                        className="mr-1"
  
                      />
  
  
                      Recordarme
  
  
                    </label>
  
  
  
  
  
                    <button
  
                      type="button"
  
  
                      disabled={cargando}
  
  
                      onClick={
                        handleRecuperarPassword
                      }
  
  
                      className="
                        text-blue-500
                        hover:underline
                      "
  
                    >
  
                      ¿Olvidaste tu contraseña?
  
  
                    </button>
  
  
                  </div>
  
  
  
  
  
  
  
                  <button
  
                    type="submit"
  
                    disabled={cargando}
  
  
                    className="
                      w-full
                      mt-4
                      py-4
                      text-xl
                      bg-green-500
                      text-white
                      font-semibold
                      rounded-lg
                      shadow-md
                      hover:bg-green-600
                      transition
                      disabled:opacity-60
                    "
  
                  >
  
  
                    {
                      cargando
  
                      ?
  
                      "Ingresando..."
  
                      :
  
                      "Entrar"
  
                    }
  
  
                  </button>
  
  
                </form>
  
  
              )
  
  
  
  
  
  
  
  
  
              :
  
              (
  
  
  
                /* =====================================================
                    REGISTRO
                ====================================================== */
  
  
                <form
  
                  onSubmit={handleRegister}
  
                  className="space-y-4"
  
                >
  
  
                  <input
  
                    type="text"
  
                    value={name}
  
  
                    onChange={(e)=>
                      setName(e.target.value)
                    }
  
  
                    placeholder="Nombre completo"
  
  
                    autoComplete="name"
  
  
                    disabled={cargando}
  
  
                    required
  
  
                    className="
                      mt-1
                      w-full
                      px-6
                      py-4
                      border
                      rounded-lg
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-500
                      text-lg
                    "
  
                  />
  
  
  
  
  
  
                  <input
  
                    type="email"
  
                    value={email}
  
  
                    onChange={(e)=>
                      setEmail(e.target.value)
                    }
  
  
                    placeholder="correo@ejemplo.com"
  
  
                    autoComplete="email"
  
  
                    disabled={cargando}
  
  
                    required
  
  
                    className="
                      mt-1
                      w-full
                      px-6
                      py-4
                      border
                      rounded-lg
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-500
                      text-lg
                    "
  
                  />
  
  
  
  
  
  
  
                  <input
  
                    type="password"
  
                    value={password}
  
  
                    onChange={(e)=>
                      setPassword(e.target.value)
                    }
  
  
                    placeholder="******"
  
  
                    autoComplete="new-password"
  
  
                    disabled={cargando}
  
  
                    required
  
  
                    className="
                      mt-1
                      w-full
                      px-6
                      py-4
                      border
                      rounded-lg
                      focus:outline-none
                      focus:ring-2
                      focus:ring-blue-500
                      text-lg
                    "
  
                  />
  
  
  
  
  
  
                  <button
  
                    type="submit"
  
                    disabled={cargando}
  
  
                    className="
                      w-full
                      mt-4
                      py-4
                      text-xl
                      bg-blue-500
                      text-white
                      font-semibold
                      rounded-lg
                      shadow-md
                      hover:bg-blue-600
                      transition
                    "
  
                  >
  
                    {
                      cargando
  
                      ?
  
                      "Registrando..."
  
                      :
  
                      "Registrarse"
  
                    }
  
  
                  </button>
  
  
                </form>
  
  
              )
  
  
            }
  
  
  
  
  
  
  
  
  
  
            {/* GOOGLE */}
  
  
            <button
  
              type="button"
  
  
              disabled={cargando}
  
  
              onClick={
                handleGoogleLogin
              }
  
  
              className="
                w-full
                mt-6
                py-4
                text-xl
                bg-white
                border
                border-gray-300
                text-gray-700
                font-semibold
                rounded-lg
                shadow-md
                hover:bg-gray-100
                transition
              "
  
            >
  
  
              {
                cargando
  
                ?
  
                "Procesando..."
  
                :
  
                activeTab === "login"
  
                ?
  
                "Iniciar sesión con Google"
  
                :
  
                "Registrarse con Google"
  
              }
  
  
  
            </button>
  
  
  
  
  
          </div>
  
  
  
        </div>
  
  
  
      </div>
  
  
    );
  
  
  }