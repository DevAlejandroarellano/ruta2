// src/servicios/rutas.servicio.js
//
// Consulta de datos de rutas / paradas para el mapa.
//
//   GET /api/rutas/:id/paradas  (endpoint público)


import {
  API_URL,
} from "../configuracion/api";



// =========================================================
// OBTENER LAS PARADAS DE UNA RUTA (ordenadas)
// =========================================================


export async function obtenerParadasDeRuta(
  rutaId
){


  // Timeout (hallazgo I12): esta llamada esta en la ruta critica
  // del arranque; sin el, un WiFi colgado congelaba la carga.
  const controlador = new AbortController();

  const temporizador = setTimeout(
    () => controlador.abort(),
    12000
  );


  let respuesta;

  try{

    respuesta = await fetch(
      `${API_URL}/rutas/${rutaId}/paradas`,
      { signal: controlador.signal }
    );

  }catch(e){

    throw new Error(
      "Sin conexión con el servidor. Revisa tu internet."
    );

  }finally{

    clearTimeout(temporizador);

  }



  const datos =
    await respuesta
      .json()
      .catch(() => []);



  if(!respuesta.ok){

    throw new Error(
      "No fue posible obtener las paradas de la ruta."
    );

  }



  // Normalizar: las coordenadas llegan como texto (DECIMAL)
  return (Array.isArray(datos) ? datos : [])

    .filter(
      (p) =>
        p.latitud != null &&
        p.longitud != null
    )

    .map((p) => ({

      id:
        p.id,

      nombre:
        p.nombre,

      orden:
        p.orden,

      latitud:
        Number(p.latitud),

      longitud:
        Number(p.longitud),

    }));

}
