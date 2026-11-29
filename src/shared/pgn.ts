import type { Color } from './variant.ts';
import type { GameResult } from './protocol.ts';

export interface PgnInput {
  names: Record<Color, string>;
  sans: readonly string[];
  result: GameResult | null;
  createdAt: number;
  tcId: string;
  initialMs: number | null;
  incrementMs: number;
}

const tag = (name: string, value: string) =>
  `[${name} "${value.replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ')}"]`;

export const resultToken = (result: GameResult | null): string =>
  !result ? '*' : result.winner === 'white' ? '1-0' : result.winner === 'black' ? '0-1' : '1/2-1/2';

const TERMINATION: Record<string, string> = {
  checkmate: 'Scacco matto',
  stalemate: 'Stallo',
  insufficient: 'Materiale insufficiente',
  repetition: 'Triplice ripetizione',
  fifty: 'Regola delle 50 mosse',
  timeout: 'Tempo scaduto',
  timeout_insufficient: 'Tempo scaduto con materiale insufficiente',
  resign: 'Abbandono',
  agreed: 'Patta concordata',
  abandoned: 'Avversario disconnesso',
};

export const makePgn = (g: PgnInput): string => {
  const date = new Date(g.createdAt).toISOString().slice(0, 10).replaceAll('-', '.');
  const token = resultToken(g.result);
  const tags = [
    tag('Event', 'Partita tra amici'),
    tag('Site', 'Scacchi dei Discepoli'),
    tag('Date', date),
    tag('White', g.names.white),
    tag('Black', g.names.black),
    tag('Result', token),
    tag('TimeControl', g.initialMs === null ? '-' : `${g.initialMs / 1000}+${g.incrementMs / 1000}`),
  ];
  if (g.result) tags.push(tag('Termination', TERMINATION[g.result.reason] ?? g.result.reason));
  const moves: string[] = [];
  g.sans.forEach((san, i) => moves.push(i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san));
  moves.push(token);
  return `${tags.join('\n')}\n\n${moves.join(' ')}\n`;
};
