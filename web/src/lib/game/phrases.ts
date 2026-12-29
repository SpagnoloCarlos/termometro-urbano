// Lo que contesta la gente en la calle cuando alguien se la lleva por delante, en tucumano y sin malas palabras.
// Van en un globo chico: hasta 45 caracteres.
export const PHRASES = [
  "¡Eh, chango! ¡Fijate por dónde vas!",
  "¡Qué hacé', loco! ¿No ves que hay gente?",
  "¡Pará un poco, chango!",
  "¿Y a vo' qué te pasa?",
  "¡Uh, chango, casi me matá'!",
  "¡Ey, ñaño, con cuidado!",
  "¿Sos o te hacé'?",
  "¡Pedí permiso, aunque sea!",
  "¿Quién te corre, chango?",
  "¡Meta correr nomá', y con esta calor!",
  "¡Andá a dormir la siesta!",
  "¡A esta hora no corre ni el perro!",
  "¡Te va a dar un patatús, chango!",
  "¡Me hiciste tirar la achilata!",
  "¡Cuidado con el sánguche de milanesa!",
  "¡Casi me volcá' las empanadas!",
  "¡La pucha, qué bruto!",
  "¡Más despacio, que no regalan nada!",
  "¡Se te va el colectivo, parece!",
  "¡Mirá cómo me dejaste, todo transpirado!",
];

/** Los que venían mirando el celular. */
export const PHONE_PHRASES = [
  "¡Uh, chango, casi me tirá' el celu!",
  "¡Pará, que estoy mandando un audio!",
  "No te vi, chango, estaba con el celu",
];

/** Saca frases mezcladas, sin repetir ninguna hasta haberlas usado todas. */
export function phraseBag(list: readonly string[], random: () => number = Math.random) {
  let bag: string[] = [];
  let last = "";
  return () => {
    if (!bag.length) {
      bag = [...list];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.length > 1 && bag[bag.length - 1] === last) bag.reverse();
    }
    return (last = bag.pop()!);
  };
}
