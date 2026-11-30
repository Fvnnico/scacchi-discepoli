export interface BotLevel {
  id: number;
  nome: string;
  nota: string;
  /** UCI "Skill Level" (0-20). */
  skill: number;
  /** Profondità massima di ricerca. */
  depth: number;
  /** Tempo massimo per mossa (ms). */
  movetimeMs: number;
  /** Tempo per valutare ciascuna carta (ms). */
  evalMs: number;
  /** Probabilità di prendere in considerazione le carte a ogni turno (Discepoli). */
  cardChance: number;
  /** Vantaggio minimo (centesimi di pedone) perché valga la pena giocare una carta. */
  cardThreshold: number;
}

export const BOT_LEVELS: readonly BotLevel[] = [
  { id: 1, nome: 'Apprendista', nota: 'fa errori ingenui', skill: 0, depth: 1, movetimeMs: 60, evalMs: 40, cardChance: 0.25, cardThreshold: 20 },
  { id: 2, nome: 'Scudiero', nota: 'gioca a naso', skill: 4, depth: 3, movetimeMs: 120, evalMs: 60, cardChance: 0.4, cardThreshold: 40 },
  { id: 3, nome: 'Soldato', nota: 'solido, ma si distrae', skill: 9, depth: 6, movetimeMs: 250, evalMs: 90, cardChance: 0.6, cardThreshold: 60 },
  { id: 4, nome: 'Veterano', nota: 'punisce le sviste', skill: 14, depth: 10, movetimeMs: 500, evalMs: 140, cardChance: 0.85, cardThreshold: 70 },
  { id: 5, nome: 'Maestro', nota: 'molto forte', skill: 18, depth: 14, movetimeMs: 900, evalMs: 200, cardChance: 1, cardThreshold: 80 },
  { id: 6, nome: 'Gran Maestro', nota: 'Stockfish al massimo', skill: 20, depth: 22, movetimeMs: 1600, evalMs: 280, cardChance: 1, cardThreshold: 80 },
];

export const DEFAULT_BOT_LEVEL = 3;

export const getBotLevel = (id: unknown): BotLevel =>
  BOT_LEVELS.find((level) => level.id === id) ?? BOT_LEVELS[DEFAULT_BOT_LEVEL - 1]!;
