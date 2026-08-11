// src/hooks/useRasterBreve.js
//
// Control de `tracksViewChanges` para Markers con vista
// personalizada en react-native-maps (Android).
//
// CAUSA RAIZ del bus invisible en Android fisico (prueba de
// campo 2026-08-09): con tracksViewChanges=false la vista hija
// del Marker se rasteriza UNA sola vez al montar; si la burbuja
// (emoji/icono con carga asincrona, borde, elevation) aun no
// termino de dibujarse en ese instante, el bitmap capturado
// queda VACIO y el marcador es invisible para siempre.
//
// Este hook mantiene el raster ACTIVO un instante tras montar y
// tras cada cambio visual (para capturar el contenido ya
// dibujado) y despues lo CONGELA — se conserva el objetivo del
// hallazgo C7: sin repintado nativo continuo (parpadeo/CPU).

import { useEffect, useState } from "react";


// Tiempo con raster activo tras montar / cambiar el contenido.
export const MS_RASTER_BREVE = 700;


export function useRasterBreve(dependencias){

  const [rasterizando, setRasterizando] = useState(true);

  useEffect(() => {

    setRasterizando(true);

    const temporizador = setTimeout(
      () => setRasterizando(false),
      MS_RASTER_BREVE
    );

    return () => clearTimeout(temporizador);

  // Las dependencias son el CONTENIDO visual del marker; las
  // decide cada marker (color, seleccion, estado en vivo...).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencias);

  return rasterizando;

}
