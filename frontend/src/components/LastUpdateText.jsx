// frontend/src/components/LastUpdateText.jsx
// Muestra "hace X segundos" o "hace X minutos" a partir del campo
// segundos_desde_actualizacion que devuelve el backend GPS.
//
// Props:
//   segundos  (number)  - segundos desde la última actualización
//   className (string)  - clases Tailwind opcionales

export default function LastUpdateText({ segundos, className = "" }) {
  if (segundos === null || segundos === undefined) return null;

  let texto;
  if (segundos < 5) {
    texto = "ahora mismo";
  } else if (segundos < 60) {
    texto = `hace ${segundos} segundo${segundos !== 1 ? "s" : ""}`;
  } else {
    const minutos = Math.floor(segundos / 60);
    texto = `hace ${minutos} minuto${minutos !== 1 ? "s" : ""}`;
  }

  return (
    <span className={`text-xs text-gray-400 ${className}`}>
      Última actualización {texto}
    </span>
  );
}
