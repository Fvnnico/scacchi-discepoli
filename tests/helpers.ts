import { Game } from '../src/server/game.ts';
import type { GameResult } from '../src/shared/protocol.ts';

export interface Clock {
  now(): number;
  advance(ms: number): void;
}

export const fakeClock = (start = 1_700_000_000_000): Clock => {
  let current = start;
  return { now: () => current, advance: (ms) => void (current += ms) };
};

export const newGame = (tcId = '10+0', clock = fakeClock(), id = 'aaaaaaaaa'): Game => {
  const game = new Game({ id, variantId: 'classic', theme: 'classico', tcId, visibility: 'private', createdAt: clock.now() });
  game.join('Anna', 'token-white', clock.now());
  game.join('Bruno', 'token-black', clock.now());
  return game;
};

export const play = (game: Game, uciMoves: readonly string[], clock: Clock): GameResult | null => {
  for (const uci of uciMoves) {
    const error = game.move(game.turn, uci, clock.now());
    if (error) throw new Error(`Mossa ${uci} rifiutata: ${error}`);
  }
  return game.result;
};
