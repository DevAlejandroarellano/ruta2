// =========================================================
// PRUEBAS: "CONTINUAR CON GOOGLE" (auth.servicio)
//
// La identidad la valida FIREBASE (signInWithCredential con el
// idToken de Google). Aqui se prueba la logica del servicio con
// el modulo nativo y firebase/auth simulados:
//   exito · cancelacion (2 formas) · error de Google · error de
//   Firebase · respuesta sin idToken · candado anti doble toque
//   · logout combinado · token para backend · sesion · entornos
//   sin configuracion / sin modulo nativo (Expo Go, honesto).
// =========================================================

const mockSignIn = jest.fn();
const mockHasPlayServices = jest.fn(async () => true);
const mockConfigure = jest.fn();
const mockGoogleSignOut = jest.fn(async () => {});

jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: {
    configure: mockConfigure,
    hasPlayServices: mockHasPlayServices,
    signIn: mockSignIn,
    signOut: mockGoogleSignOut,
  },
  statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED" },
}));

jest.mock("../src/configuracion/google", () => ({
  GOOGLE_WEB_CLIENT_ID: "web-client-id-de-prueba.apps.googleusercontent.com",
}));

jest.mock("../src/configuracion/firebase", () => ({
  auth: { currentUser: null },
}));

const mockCredential = jest.fn(() => ({ tipo: "credencial-google" }));
const mockSignInWithCredential = jest.fn();
const mockFirebaseSignOut = jest.fn(async () => {});
const mockOnAuthStateChanged = jest.fn();

jest.mock("firebase/auth", () => ({
  GoogleAuthProvider: { credential: (...a) => mockCredential(...a) },
  signInWithCredential: (...a) => mockSignInWithCredential(...a),
  signOut: (...a) => mockFirebaseSignOut(...a),
  onAuthStateChanged: (...a) => mockOnAuthStateChanged(...a),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  updateProfile: jest.fn(),
}));


import {
  iniciarSesionConGoogle,
  estadoGoogleSignIn,
  cerrarSesion,
  obtenerTokenActual,
  esperarSesion,
} from "../src/servicios/auth.servicio";


const USUARIO = {
  uid: "uid-real-de-google",
  getIdToken: jest.fn(async () => "id-token-firebase"),
};

const MENSAJE_AMIGABLE = "No pudimos iniciar sesión. Intenta nuevamente.";


beforeEach(() => {
  jest.clearAllMocks();
});


describe("2-4. inicio con Google", () => {

  test("2/4/7. exito: idToken de Google → credencial → Firebase → sesion", async () => {

    mockSignIn.mockResolvedValueOnce({
      type: "success",
      data: { idToken: "id-token-de-google" },
    });
    mockSignInWithCredential.mockResolvedValueOnce({ user: USUARIO });

    const r = await iniciarSesionConGoogle();

    expect(mockConfigure).toHaveBeenCalledWith({
      webClientId: "web-client-id-de-prueba.apps.googleusercontent.com",
    });
    expect(mockCredential).toHaveBeenCalledWith("id-token-de-google");
    expect(mockSignInWithCredential).toHaveBeenCalledTimes(1);
    expect(r.usuario.uid).toBe("uid-real-de-google");

  });


  test("5a. el usuario cancela (respuesta type=cancelled): sin error fatal", async () => {

    mockSignIn.mockResolvedValueOnce({ type: "cancelled", data: null });

    const r = await iniciarSesionConGoogle();

    expect(r).toEqual({ cancelado: true });
    expect(mockSignInWithCredential).not.toHaveBeenCalled();

  });


  test("5b. el usuario cancela (excepcion SIGN_IN_CANCELLED): sin error fatal", async () => {

    mockSignIn.mockRejectedValueOnce({ code: "SIGN_IN_CANCELLED" });

    const r = await iniciarSesionConGoogle();

    expect(r).toEqual({ cancelado: true });
    expect(mockSignInWithCredential).not.toHaveBeenCalled();

  });


  test("6. error de Google → mensaje entendible, sin detalles tecnicos", async () => {

    mockSignIn.mockRejectedValueOnce({
      code: "PLAY_SERVICES_NOT_AVAILABLE",
      message: "DEVELOPER_ERROR interno con token xyz",
    });

    await expect(iniciarSesionConGoogle()).rejects.toThrow(MENSAJE_AMIGABLE);

  });


  test("8. Firebase rechaza la credencial → mensaje entendible", async () => {

    mockSignIn.mockResolvedValueOnce({
      type: "success",
      data: { idToken: "id-token-de-google" },
    });
    mockSignInWithCredential.mockRejectedValueOnce(
      new Error("auth/invalid-credential")
    );

    await expect(iniciarSesionConGoogle()).rejects.toThrow(MENSAJE_AMIGABLE);

  });


  test("respuesta sin idToken → mensaje entendible (nada se inventa)", async () => {

    mockSignIn.mockResolvedValueOnce({ type: "success", data: {} });

    await expect(iniciarSesionConGoogle()).rejects.toThrow(MENSAJE_AMIGABLE);
    expect(mockSignInWithCredential).not.toHaveBeenCalled();

  });

});


describe("3. doble toque", () => {

  test("dos llamadas concurrentes abren UN solo selector de Google", async () => {

    let resolverGoogle;
    mockSignIn.mockReturnValueOnce(
      new Promise((res) => { resolverGoogle = res; })
    );
    mockSignInWithCredential.mockResolvedValueOnce({ user: USUARIO });

    const primera = iniciarSesionConGoogle();
    const segunda = await iniciarSesionConGoogle();   // toque doble

    expect(segunda).toEqual({ cancelado: true });
    expect(mockSignIn).toHaveBeenCalledTimes(1);

    resolverGoogle({ type: "success", data: { idToken: "tok" } });
    await primera;

  });

});


describe("10. logout", () => {

  test("cierra sesion de Google Y de Firebase", async () => {

    await cerrarSesion();

    expect(mockGoogleSignOut).toHaveBeenCalledTimes(1);
    expect(mockFirebaseSignOut).toHaveBeenCalledTimes(1);

  });

});


describe("9/11/12. sesion persistida y token para el backend", () => {

  test("esperarSesion entrega el usuario restaurado por Firebase", async () => {

    // Como el SDK real: el observador se invoca ASINCRONO.
    mockOnAuthStateChanged.mockImplementationOnce((_auth, cb) => {
      queueMicrotask(() => cb(USUARIO));
      return () => {};
    });

    const u = await esperarSesion();

    expect(u.uid).toBe("uid-real-de-google");

  });


  test("obtenerTokenActual devuelve el ID token Firebase (contrato del backend)", async () => {

    mockOnAuthStateChanged.mockImplementationOnce((_auth, cb) => {
      queueMicrotask(() => cb(USUARIO));
      return () => {};
    });

    const token = await obtenerTokenActual();

    expect(token).toBe("id-token-firebase");

  });


  test("13. sin sesion no hay token (el backend respondera 401)", async () => {

    mockOnAuthStateChanged.mockImplementationOnce((_auth, cb) => {
      queueMicrotask(() => cb(null));
      return () => {};
    });

    await expect(obtenerTokenActual()).rejects.toThrow();

  });

});


describe("entornos sin Google (honestidad)", () => {

  test("estadoGoogleSignIn disponible con modulo y configuracion", () => {
    expect(estadoGoogleSignIn()).toEqual({ disponible: true, motivo: null });
  });


  test("sin Web Client ID configurado → no disponible, motivo claro", () => {

    jest.resetModules();

    jest.doMock("../src/configuracion/google", () => ({
      GOOGLE_WEB_CLIENT_ID: "",
    }));

    const servicio = require("../src/servicios/auth.servicio");

    expect(servicio.estadoGoogleSignIn()).toEqual({
      disponible: false,
      motivo: "sin_config",
    });

  });


  test("sin modulo nativo (Expo Go) → no disponible, la app no truena", () => {

    jest.resetModules();

    // Configuracion valida PERO sin el modulo nativo instalado
    // (asi se comporta Expo Go).
    jest.doMock("../src/configuracion/google", () => ({
      GOOGLE_WEB_CLIENT_ID: "web-client-id-de-prueba.apps.googleusercontent.com",
    }));

    jest.doMock("@react-native-google-signin/google-signin", () => {
      throw new Error("modulo nativo ausente (Expo Go)");
    });

    const servicio = require("../src/servicios/auth.servicio");

    expect(servicio.estadoGoogleSignIn()).toEqual({
      disponible: false,
      motivo: "sin_modulo",
    });

  });

});
