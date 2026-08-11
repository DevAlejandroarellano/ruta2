// app.config.js
//
// Configuracion DINAMICA de Expo del CHOFER. Extiende app.json
// (base estatica) y agrega los valores que NO deben vivir en el
// repositorio (mismo patron que app-estudiante):
//
//   GOOGLE_MAPS_API_KEY_ANDROID → android.config.googleMaps.apiKey
//     (el prebuild la escribe como meta-data
//      com.google.android.geo.API_KEY del AndroidManifest;
//      react-native-maps la necesita en el APK)
//
// De donde sale la variable:
//   - Desarrollo local:  archivo .env (ver .env.example; NUNCA
//     versionar el .env real). Expo CLI lo carga automaticamente.
//   - Builds EAS:        variable de entorno del proyecto EAS
//     @jorgais/app-chofer (environments development/preview).
//
// La key es la misma "Ruta Durango - maps" del proyecto Google
// Cloud, con la restriccion Android del chofer:
//   package com.rutadurango.chofer
//   SHA-1  43:D0:C6:F5:C6:79:99:E8:23:B5:44:1C:10:F4:2C:29:38:A0:CF:D5
//
// NUNCA escribir la key aqui ni en app.json.

module.exports = ({ config }) => {

  const claveMaps =
    process.env.GOOGLE_MAPS_API_KEY_ANDROID ?? "";

  if (!claveMaps) {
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
