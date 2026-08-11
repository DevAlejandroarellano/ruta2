// app.config.js
//
// Configuracion DINAMICA de Expo. Extiende app.json (que sigue
// siendo la base estatica) y agrega los valores que NO deben
// vivir en el repositorio:
//
//   GOOGLE_MAPS_API_KEY_ANDROID → android.config.googleMaps.apiKey
//     (la inyecta el prebuild como meta-data
//      com.google.android.geo.API_KEY del AndroidManifest)
//
// De donde sale la variable:
//   - Desarrollo local:  archivo .env (ignorado por git; ver
//     .env.example). Expo CLI lo carga automaticamente.
//   - Builds EAS:        variable de entorno del proyecto EAS
//     (eas env:create ... --visibility secret); el perfil
//     "development" de eas.json declara environment=development.
//
// NUNCA escribir la key aqui ni en app.json.

module.exports = ({ config }) => {

  const claveMaps =
    process.env.GOOGLE_MAPS_API_KEY_ANDROID ?? "";

  if (!claveMaps) {
    // Aviso honesto en expo config / expo start / EAS build:
    // sin la variable, el APK compila pero el mapa sale vacio.
    console.warn(
      "[app.config] GOOGLE_MAPS_API_KEY_ANDROID no definida: " +
      "el build Android saldria SIN Google Maps."
    );
  }

  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...(config.android?.config ?? {}),
        ...(claveMaps
          ? { googleMaps: { apiKey: claveMaps } }
          : {}),
      },
    },
  };

};
