import { parseSquare, squareFile, squareRank } from 'chessops/util';

/** Gli angoli ZEN (a1/h8): nessuna abilità può usarli come bersaglio o destinazione. */
export const isZenCorner = (square: string): boolean => square === 'a1' || square === 'h8';

/** Le 8 case adiacenti a una casa data, dentro la scacchiera. */
export const neighbors = (square: string): string[] => {
  const sq = parseSquare(square);
  if (sq === undefined) return [];
  const file = squareFile(sq);
  const rank = squareRank(sq);
  const out: string[] = [];
  for (let df = -1; df <= 1; df += 1) {
    for (let dr = -1; dr <= 1; dr += 1) {
      if (df === 0 && dr === 0) continue;
      const f = file + df;
      const r = rank + dr;
      if (f < 0 || f > 7 || r < 0 || r > 7) continue;
      out.push('abcdefgh'[f]! + String(r + 1));
    }
  }
  return out;
};

/** Le 4 traiettorie in linea retta (su/giù/sinistra/destra) da una casa, dalla più vicina alla più lontana. */
export const straightRays = (square: string): string[][] => {
  const sq = parseSquare(square);
  if (sq === undefined) return [];
  const file = squareFile(sq);
  const rank = squareRank(sq);
  const directions: Array<[number, number]> = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];
  return directions.map(([df, dr]) => {
    const ray: string[] = [];
    let f = file + df;
    let r = rank + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      ray.push('abcdefgh'[f]! + String(r + 1));
      f += df;
      r += dr;
    }
    return ray;
  });
};

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type File = (typeof FILES)[number];

export const squaresOnFile = (file: string): string[] => {
  if (!FILES.includes(file as File)) return [];
  return Array.from({ length: 8 }, (_, i) => `${file}${i + 1}`);
};
