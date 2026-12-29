// Los cinco niveles de "Cruzar la siesta". Las posiciones están en metros locales de cada juego_<n>.json
// (x hacia el este, y hacia el sur) y se acomodan solas al lugar transitable más cercano.

export type Point = [x: number, y: number];

export type Level = {
  id: number;
  zone: string;
  title: string; // recorrido
  hint: string; // lo nuevo del nivel
  barrio: string; // slug de la página para seguir leyendo
  barrioName: string;
  hour: number; // hora de salida, con decimales
  start: Point;
  goal: Point;
  goalName: string;
  drain: number; // vida que se pierde por segundo a pleno sol, caminando, sobre un suelo a 44 °C
  target: number; // segundos para la estrella de tiempo
  water: Point[];
  closures: Point[];
  traffic: number; // metros entre vehículos en las calles principales: menos es más tránsito
  crowd: number; // metros de vereda por cada peatón o grupo
  encounters: number; // metros de vereda entre situaciones que hacen perder tiempo
};

export const LEVELS: Level[] = [
  {
    id: 1,
    zone: "Yerba Buena",
    title: "Hasta la Plaza Vieja",
    hint: "Buscá la vereda con sombra, esquivá a la gente y mirá antes de cruzar. En la plazoleta recuperás vida.",
    barrio: "yerba-buena",
    barrioName: "Yerba Buena",
    hour: 17.5,
    start: [165, 1035],
    goal: [670, 645],
    goalName: "Plaza Vieja",
    drain: 0.65,
    target: 110,
    water: [],
    closures: [],
    traffic: 150,
    crowd: 40,
    encounters: 130,
  },
  {
    id: 2,
    zone: "Ciudadela",
    title: "Del Parque Avellaneda a El Bosque",
    hint: "Aparecen las botellas de agua. Correr ahorra tiempo, pero cansa más por cada metro.",
    barrio: "el-bosque",
    barrioName: "El Bosque",
    hour: 17,
    start: [760, 1105],
    goal: [540, 130],
    goalName: "El Bosque",
    drain: 0.42,
    target: 235,
    water: [[620, 620], [150, 560]],
    closures: [],
    traffic: 95,
    crowd: 32,
    encounters: 140,
  },
  {
    id: 3,
    zone: "Barrio Sur",
    title: "De la Plaza Belgrano a la Plaza Yrigoyen",
    hint: "Más avenidas y más gente. Los autos y los colectivos no frenan, y los grupos ocupan toda la vereda.",
    barrio: "sur",
    barrioName: "Barrio Sur",
    hour: 16.25,
    start: [410, 560],
    goal: [1400, 490],
    goalName: "Plaza Hipólito Yrigoyen",
    drain: 0.38,
    target: 220,
    water: [[650, 750], [1130, 700]],
    closures: [],
    traffic: 75,
    crowd: 27,
    encounters: 125,
  },
  {
    id: 4,
    zone: "Barrio Norte",
    title: "Por la Plaza Urquiza hasta la Plaza Alberdi",
    hint: "Hay calles cortadas que no salen en el mapa. Si te topás con una, buscá otra.",
    barrio: "norte",
    barrioName: "Barrio Norte",
    hour: 15.5,
    start: [1370, 800],
    goal: [325, 635],
    goalName: "Plaza Alberdi",
    drain: 0.35,
    target: 265,
    water: [[900, 540], [640, 480]],
    closures: [[838, 685], [841, 370], [523, 454]],
    traffic: 74,
    crowd: 23,
    encounters: 115,
  },
  {
    id: 5,
    zone: "Centro",
    title: "Del Centro al Parque 9 de Julio",
    hint: "Con el sol tan alto casi no hay sombra de edificios. Contá con los árboles, el agua y las plazas.",
    barrio: "centro",
    barrioName: "Centro",
    hour: 14.5,
    start: [100, 760],
    goal: [1690, 650],
    goalName: "Parque 9 de Julio",
    drain: 0.21,
    target: 340,
    water: [[1000, 790], [1290, 690], [1530, 735]],
    closures: [[1459, 808], [1087, 649]],
    traffic: 80,
    crowd: 21,
    encounters: 110,
  },
];
