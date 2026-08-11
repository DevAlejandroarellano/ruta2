// Se ejecuta antes de cargar los modulos de cada suite.
// dotenv NO sobreescribe variables ya definidas, asi que este
// valor gana sobre backend/.env: las pruebas SIEMPRE corren
// contra la base de datos de prueba, nunca contra la real.

process.env.DB_NOMBRE = "ruta_durango_test";

process.env.NODE_ENV = "test";

// Cada suite controla CORS_ORIGENES explicitamente.
delete process.env.CORS_ORIGENES;
