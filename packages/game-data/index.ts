import type { Club } from "../game-types/index.ts";
// Skill is the current role rating. Index 11 is the substitute.
function squad(
  name: string,
  short: string,
  style: string,
  shape: string,
  roster: string,
  ratings: number[],
): Club {
  const roles = [
    "TW",
    ...shape
      .split("-")
      .flatMap((n, i) => Array(Number(n)).fill(["AB", "MF", "ST"][i])),
    "BANK",
  ];
  return {
    name,
    short,
    style,
    shape,
    players: roster.split(" ").map((name, i) => ({
      name,
      role: roles[i],
      number: [1, 2, 4, 5, 3, 6, 8, 7, 10, 9, 11, 14][i],
      skill: ratings[i],
    })),
  };
}
export const teams = [
  squad(
    "Hafen FC",
    "HFC",
    "Gegenpressing",
    "4-3-3",
    "Martens Sato Kosch Brandt Özcan Hansen Kito Reis Voss Silva Güler Maas",
    [80, 82, 80, 78, 79, 84, 78, 84, 80, 80, 82, 77],
  ),
  squad(
    "Union 04",
    "U04",
    "Ballbesitz",
    "3-5-2",
    "Santos Bello Stark Winter Dao Kim Roth Arslan Núñez Malik Kern Neri",
    [80, 78, 84, 82, 83, 80, 82, 80, 84, 78, 78, 77],
  ),
  squad(
    "Atletico Nero",
    "NER",
    "Konter",
    "5-3-2",
    "Costa Riva Blum Marin Vega Sosa Aziz Paz Wolf Bardi Lima Cai",
    [80, 80, 82, 84, 77, 78, 80, 82, 78, 84, 84, 77],
  ),
] as const;
export const cards = [
  [
    [
      "Falsche 9",
      "Zieh den Manndecker aus der Kette.",
      "Manndeckung",
      "Tief stehen",
      8,
    ],
    [
      "Flügellauf",
      "Umspiele eine tief stehende Kette.",
      "Tief stehen",
      "Doppeln",
      7,
    ],
    [
      "Steilpass",
      "Nutze die Lücke hinter dem Pressing.",
      "Pressing",
      "Manndeckung",
      6,
    ],
    ["Blitzkonter", "Greif die freie Seite an.", "Doppeln", "Pressing", 10],
  ],
  [
    [
      "Manndeckung",
      "Folge dem Zielspieler in die Tiefe.",
      "Steilpass",
      "Falsche 9",
      2,
    ],
    [
      "Doppeln",
      "Schließe mit zwei Spielern die Außenbahn.",
      "Flügellauf",
      "Blitzkonter",
      1,
    ],
    [
      "Tief stehen",
      "Halte die letzte Linie kompakt.",
      "Falsche 9",
      "Flügellauf",
      3,
    ],
    [
      "Pressing",
      "Störe den ersten Pass des Konters.",
      "Blitzkonter",
      "Steilpass",
      5,
    ],
  ],
] as const;
export const matrix = [
  [2, 1, 0, 1],
  [1, 0, 2, 1],
  [0, 1, 1, 2],
  [1, 2, 1, 0],
] as const;
// Why a pairing ends as it does, indexed like matrix[attack][defense].
export const insights = [
  [
    "Der Manndecker folgt der Neun ins Mittelfeld, hinter ihm reißt die Kette auf.",
    "Gedoppelt wird außen, die Mitte bleibt halb offen. Ein Abschluss, aber kein freier.",
    "Die tiefe Kette lässt die Neun kommen und hält die Räume dahinter zu.",
    "Das Pressing jagt den Ball, die Neun löst sich gerade noch zur halben Chance.",
  ],
  [
    "Der Außen hat seinen Gegenspieler am Hals, die Flanke kommt bedrängt.",
    "Zwei gegen einen auf der Außenbahn. Der Flügellauf endet an der Seitenlinie.",
    "Die Kette steht eng im Zentrum, außen ist alles frei für die Flanke.",
    "Das Pressing verschiebt zum Ball, der Seitenwechsel kommt knapp durch.",
  ],
  [
    "Jeder Läufer hat einen Schatten. Der Steilpass findet keinen freien Mann.",
    "Gedoppelt wird außen, durch die Mitte geht der Pass, aber spitz.",
    "Hinter der tiefen Kette ist kaum Platz. Der Pass kommt an, der Winkel ist eng.",
    "Das Pressing rückt hoch, dahinter liegt die ganze Hälfte offen.",
  ],
  [
    "Die Manndecker laufen mit zurück. Der Konter wird langsamer, bleibt aber gefährlich.",
    "Beim Doppeln sind zwei Mann gebunden, die freie Seite ist verwaist.",
    "Die tiefe Abwehr ist schon sortiert, der Konter muss durch Beton.",
    "Das Pressing erstickt den ersten Pass, der Konter kommt nie ins Laufen.",
  ],
] as const;

/** Build-up lanes, left to right. */
export const zones = ["links", "Mitte", "rechts"] as const;
/** Favourite lanes per attack card: Falsche 9, Flügellauf, Steilpass, Blitzkonter. */
export const lanes: readonly (readonly number[])[] = [[1], [0, 2], [1], [0, 2]];
