import type { Kind } from "./encounters";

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

/** Cada situación: el aviso en pantalla, cómo llama de lejos, qué dice al alcanzarte (en orden) y qué dice si zafás. */
export const SITUATIONS: Record<Kind, { message: string; call: string[]; talk: string[][]; miss: string[] }> = {
  dona: {
    message: "Una vecina te sacó charla",
    call: ["¡Vení, m'hijo, que te cuento algo!", "¡Ay, qué bueno que te encuentro!", "¡Chango! ¿Vo' no so' del barrio?"],
    talk: [
      ["¿Vo' so' algo de la Marta, la de la otra cuadra?", "Igualito a ella so'. ¡Mandale saludos!"],
      ["¿Has visto lo que está la calor?", "Y dicen que mañana va a estar peor..."],
      ["¿Te has enterado de lo del Cacho?", "Yo no te he dicho nada, ¿eh?"],
      ["¿Has almorzado? Estás flaquito...", "Esperá, que te doy unas empanadas"],
    ],
    miss: ["¡Qué chango maleducado!", "¡Bueno, otro día te cuento!"],
  },
  hincha: {
    message: "Un hincha te frenó para hablar de fútbol",
    call: ["¡Eh, chango! ¿De qué cuadro so'?", "¡Vení, vení! ¡Una pregunta!"],
    talk: [
      ["¿So' del Deca o del Santo?", "¡Pensá bien lo que me va' a decir!"],
      ["¿Has visto el clásico?", "¡Era penal, chango! ¡Era penal!"],
      ["Este año ascendemo', acordate", "Lo mismo dije el año pasado..."],
    ],
    miss: ["¡Seguro que no te gusta el fútbol!", "¡Amargo!"],
  },
  rifa: {
    message: "Te quisieron vender una rifa",
    call: ["¡Chango, una rifita!", "¡Colaborá con el club!"],
    talk: [
      ["Es para el viaje de egresados...", "Se sortea un lechón. ¿Qué número queré'?"],
      ["Una rifita para el club del barrio", "¿No tené' cambio? Esperá que busco..."],
      ["El primer premio es una pelopincho", "¡Con esta calor te viene al pelo!"],
    ],
    miss: ["¡Era para una buena causa!", "¡Dale, que me queda uno solo!"],
  },
  achilata: {
    message: "Paraste a tomar una achilata: refresca, pero demora",
    call: ["¡Achilata, achilataaa!", "¡Hay achilata, bien fresquita!"],
    talk: [["¡Una achilata para el amigo!", "Tomá tranquilo, que se derrite"], ["¿Cucurucho o vasito?", "¡Listo! Bien coloradita"]],
    miss: ["¡Vo' te la perdé'!"],
  },
  perro: {
    message: "Te torea un perro: vas más lento hasta que se calma",
    call: ["¡Guau! ¡Guau, guau!", "¡Grrr... guau!"],
    talk: [["¡Guau, guau, guau!"], ["¡Grrrr! ¡Guau!"]],
    miss: ["¡Guau!"],
  },
  bombucha: {
    message: "¡Bombuchazo! Quedaste empapado, pero más fresco",
    call: ["¡Agua vaaa!", "¡Tomá, es carnaval!"],
    talk: [["¡Te hemo' mojado todo!"], ["¡Ja, ja! ¡En toda la jeta!"]],
    miss: ["¡Uh, le erré!", "¡Ya te vamo' a agarrar!"],
  },
  naranja: { message: "Te resbalaste con unas naranjas agrias. Caminando no pasa", call: [], talk: [], miss: [] },
};

/** Saca frases mezcladas, sin repetir ninguna hasta haberlas usado todas. */
export function phraseBag<T>(list: readonly T[], random: () => number = Math.random) {
  let bag: T[] = [];
  let last: T | undefined;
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
