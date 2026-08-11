module.exports = {

    testEnvironment: "node",

    // Fija DB_NOMBRE=ruta_durango_test ANTES de cargar cualquier modulo.
    setupFiles: ["<rootDir>/tests/setup-env.js"],

    // Crea la BD de prueba desde schema.sql + migraciones 001..007.
    globalSetup: "<rootDir>/tests/global-setup.js",

    // Sustituye Firebase Admin por un mock: los tokens de prueba
    // tienen la forma "uid:<identificador>".
    moduleNameMapper: {
        "configuracion/firebaseAdmin$":
            "<rootDir>/tests/mocks/firebaseAdmin.mock.js",
    },

    testTimeout: 30000,

};
