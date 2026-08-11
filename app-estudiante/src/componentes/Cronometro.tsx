// Cuenta regresiva sincronizada con el servidor.
//
// El valor vive en ESTADO (useCountdown): render puro, seguro
// para el React Compiler. Este componente es lo UNICO que se
// re-renderiza cada segundo (no el mapa ni la pantalla).

import { Text } from "react-native";

import { useCountdown } from "../hooks/useCountdown";

import { formatearCuenta } from "../nucleo/cronometro";


export function Cronometro({
  saleEn,
  style,
}: {
  saleEn: string;
  style?: any;
}){

  const restanteMs = useCountdown(saleEn);

  return (
    <Text style={style} allowFontScaling={false}>
      {formatearCuenta(restanteMs)}
    </Text>
  );

}
