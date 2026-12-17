/**
 * Simulatore di bilanciamento delle abilità: partite Stockfish con aperture casuali, e in 5 momenti
 * di ogni partita si confronta il miglior uso di ogni carta con la miglior mossa normale.
 * Uso: `GAMES=150 npm run bilanciamento` (variabili: GAMES, DEPTH, CAP, ENGINES, SEED, OUT=righe.json).
 * Stockfish valuta come scacchi normali (ignora carte in mano e pescate): i numeri servono a confrontare le carte.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { Chess } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import type { Role } from 'chessops/types';
import { UciEngine, MATE_SCORE } from '../src/client/bot/uci.ts';
import type { EngineTransport } from '../src/client/bot/uci.ts';
import { legalUcis } from '../src/client/bot/heuristic.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { banEvasionPaths } from '../src/shared/abilities/ban-evasion.ts';
import { discepoliFromFen } from '../src/shared/discepoli.ts';
import { initialExtraState, isEcoAbility } from '../src/shared/discepoli-types.ts';
import type { AbilityId, AbilityPayload } from '../src/shared/discepoli-types.ts';
import type { Position } from '../src/shared/variant.ts';

const GAMES = Number(process.env.GAMES ?? 40);
const DEPTH = Number(process.env.DEPTH ?? 9);
const CAP = Number(process.env.CAP ?? 24);
const ENGINES = Number(process.env.ENGINES ?? 4);
const SAMPLE_PLIES = [14, 22, 30, 40, 52];
const IDS = (Object.keys(ABILITIES) as AbilityId[]).filter((id) => !isEcoAbility(id));

const KIND: Record<string, string> = {
  rivolta: 'squares', 'comunicato-in-maiuscolo': 'none', 'fuori-dai-piedi': 'none', 'purga-purga': 'file',
  'al-patibolo': 'square', 'governo-fantoccio': 'squarePair', ronin: 'roleAndSquare', 'manda-la-mappa': 'square',
  'ban-evasion': 'banEvasion', 'colpo-di-stato': 'square', 'raggio-di-pippo': 'none', cannonata: 'square',
  degradazione: 'square', 'cambio-di-colore': 'squarePair', 'elezioni-anticipate': 'square', 'alt-account': 'squarePair',
  'ricomincia-da-capo': 'squarePair', linciaggio: 'squarePair',
};

let seed = Number(process.env.SEED ?? 7);
const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

const nodeTransport = (): EngineTransport => {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url))]);
  const t: EngineTransport = {
    postMessage: (c) => child.stdin.write(`${c}\n`),
    onmessage: null,
    terminate: () => child.kill(),
  };
  child.on('exit', (code) => {
    if (!code) return;
    console.error('stockfish uscito', code, last);
    t.onerror?.();
  });
  let last = '';
  const post = t.postMessage;
  t.postMessage = (c) => {
    if (c.startsWith('position')) last = c;
    post(c);
  };
  createInterface({ input: child.stdout }).on('line', (line) => t.onmessage?.(line));
  return t;
};

const engines = Array.from({ length: ENGINES }, () => new UciEngine(nodeTransport(), { Hash: 16 }));
const searchSafe = async (engine: UciEngine, fen: string, depth: number) => {
  const timer = setTimeout(() => {
    console.error('timeout', fen);
    engine.stop();
  }, 4000);
  try {
    return await engine.search({ fen, depth });
  } finally {
    clearTimeout(timer);
  }
};
// Stockfish WASM va in crash con più di 8 pedoni per colore (Ronin può crearne un nono) e con posizioni
// illegali: si tolgono i pedoni in eccesso senza scoprire scacchi e se ne somma il valore a mano.
const engineFen = (fen: string): { fen: string; bonus: number } => {
  const setup = parseFen(fen).unwrap();
  const legal = () => Chess.fromSetup(setup).isOk;
  const wasLegal = legal();
  let bonus = 0;
  for (const color of ['white', 'black'] as const) {
    let extra = setup.board.pieces(color, 'pawn').size() - 8;
    for (const square of setup.board.pieces(color, 'pawn')) {
      if (extra <= 0) break;
      setup.board.take(square);
      if (wasLegal && !legal()) {
        setup.board.set(square, { role: 'pawn', color });
        continue;
      }
      extra--;
      bonus += (setup.turn === color ? 1 : -1) * 90;
    }
  }
  return { fen: makeFen(setup), bonus };
};
const evalFen = async (engine: UciEngine, fen: string, depth: number): Promise<number> => {
  const safe = engineFen(fen);
  return clamp(((await searchSafe(engine, safe.fen, depth)).scoreCp ?? 0) + safe.bonus);
};
const clamp = (v: number) => Math.max(-MATE_SCORE, Math.min(MATE_SCORE, v));

const START_COUNT: Record<Role, number> = { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1, king: 1 };
const capturedOwn = (fen: string) => {
  const chess = Chess.fromSetup((discepoliFromFen(fen) as unknown as { pos: Chess }).pos.toSetup()).unwrap();
  const out = { white: [] as Role[], black: [] as Role[] };
  for (const color of ['white', 'black'] as const) {
    for (const role of Object.keys(START_COUNT) as Role[]) {
      const left = chess.board[color].intersect(chess.board[role]).size();
      for (let i = left; i < START_COUNT[role]; i++) out[color].push(role);
    }
  }
  return out;
};

const discepoliPosition = (fen: string): Position => {
  const extra = initialExtraState();
  extra.abilities.white.hand = [...IDS];
  extra.abilities.black.hand = [...IDS];
  extra.capturedOwn = capturedOwn(fen);
  return discepoliFromFen(fen, extra)!;
};

const subsets = (list: string[], max: number): string[][] => {
  const out: string[][] = [];
  const rec = (start: number, acc: string[]) => {
    if (acc.length) out.push([...acc]);
    if (acc.length === max) return;
    for (let i = start; i < list.length; i++) rec(i + 1, [...acc, list[i]!]);
  };
  rec(0, []);
  return out;
};

const payloadsFor = (pos: Position, id: AbilityId): AbilityPayload[] => {
  const kind = KIND[id];
  const targets = pos.abilityTargets!(id);
  const color = pos.turn;
  switch (kind) {
    case 'none':
      return pos.abilityAvailable!(id) ? [{ type: 'none' }] : [];
    case 'file':
      return targets.map((file) => ({ type: 'file', file }));
    case 'square':
      return targets.map((square) => ({ type: 'square', square }));
    case 'squares':
      return subsets(targets, 3).map((squares) => ({ type: 'squares', squares }));
    case 'squarePair': {
      const out: AbilityPayload[] = [];
      for (let i = 0; i < targets.length; i++) for (let j = i + 1; j < targets.length; j++) out.push({ type: 'squarePair', a: targets[i]!, b: targets[j]! });
      return out;
    }
    case 'roleAndSquare': {
      const roles = [...new Set(capturedOwn(pos.fen)[color].filter((r) => r !== 'queen'))];
      return roles.flatMap((role) => targets.map((square) => ({ type: 'roleAndSquare', role, square }) as AbilityPayload));
    }
    case 'banEvasion':
      return banEvasionPaths(pos.fen, color).map((squares) => ({ type: 'squares', squares }));
  }
  return [];
};

const shuffle = <T,>(list: T[]): T[] => {
  const c = [...list];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [c[i], c[j]] = [c[j]!, c[i]!];
  }
  return c;
};

// --- Fase 1: partite Stockfish con aperture casuali ---
const generateGame = async (engine: UciEngine, g: number) => {
  let pos = Chess.default();
  const samples: { game: number; ply: number; fen: string }[] = [];
  for (let ply = 0; ply < 60; ply++) {
    if (pos.isEnd()) break;
    const fen = makeFen(pos.toSetup());
    if (SAMPLE_PLIES.includes(ply)) samples.push({ game: g, ply, fen });
    const legal = legalUcis(discepoliPosition(fen));
    let uci: string;
    if (ply < 4 || rng() < 0.03) uci = legal[Math.floor(rng() * legal.length)]!;
    else uci = (await searchSafe(engine, fen, 6)).move ?? legal[0]!;
    const next = discepoliPosition(fen).play(uci);
    if (!next) break;
    pos = Chess.fromSetup((next.position as unknown as { pos: Chess }).pos.toSetup()).unwrap();
  }
  return samples;
};

// --- Fase 2: valore di ogni abilità rispetto alla miglior mossa ---
interface Row {
  game: number; ply: number; ability: AbilityId; uses: number; baseline: number; best: number | null;
  mate: boolean; check: boolean; label?: string; taken?: string; fen?: string;
}

const ROLE_CH: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const takenRoles = (before: string, after: string, enemyLower: boolean): string => {
  const count = (fen: string) => {
    const c: Record<string, number> = {};
    for (const ch of fen.split(' ')[0]!) if (/[a-z]/i.test(ch)) c[ch] = (c[ch] ?? 0) + 1;
    return c;
  };
  const b = count(before);
  const a = count(after);
  const out: string[] = [];
  for (const ch of 'pnbrq') {
    const key = enemyLower ? ch : ch.toUpperCase();
    for (let i = a[key] ?? 0; i < (b[key] ?? 0); i++) out.push(ROLE_CH[ch]!);
  }
  return out.join('+');
};

const analyse = async (engine: UciEngine, sample: { game: number; ply: number; fen: string }): Promise<Row[]> => {
  const pos = discepoliPosition(sample.fen);
  const baseline = clamp((await searchSafe(engine, sample.fen, DEPTH)).scoreCp ?? 0);
  const rows: Row[] = [];
  for (const id of IDS) {
    const results = payloadsFor(pos, id)
      .map((payload) => pos.playAction!({ kind: 'ability', id, payload }))
      .filter((p): p is NonNullable<typeof p> => !!p);
    const uniq = [...new Map(results.map((r) => [r.position.fen, r])).values()];
    let best: number | null = null;
    let mate = false;
    let check = false;
    let bestPlayed: (typeof uniq)[number] | null = null;
    const t0 = Date.now();
    for (const played of shuffle(uniq).slice(0, CAP)) {
      const outcome = played.position.outcome();
      let score: number;
      if (outcome?.winner === pos.turn) {
        score = MATE_SCORE;
        mate = true;
      } else if (outcome) score = 0;
      else score = -(await evalFen(engine, played.position.fen, DEPTH - 1));
      if (played.position.isCheck) check = true;
      if (best === null || score > best) {
        best = score;
        bestPlayed = played;
      }
    }
    if (process.env.TRACE) console.error(id, uniq.length, Date.now() - t0, 'ms');
    rows.push({
      game: sample.game, ply: sample.ply, ability: id, uses: uniq.length, baseline, best, mate, check,
      label: bestPlayed?.label, taken: bestPlayed ? takenRoles(sample.fen, bestPlayed.position.fen, pos.turn === 'white') : undefined,
      fen: sample.fen,
    });
  }
  return rows;
};

const pool = async <T, R>(items: T[], work: (engine: UciEngine, item: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = [];
  let next = 0;
  let done = 0;
  await Promise.all(
    engines.map(async (engine) => {
      while (next < items.length) {
        const item = items[next++]!;
        out.push(await work(engine, item));
        done++;
        if (done % 10 === 0) console.error(`  ${done}/${items.length}`);
      }
    }),
  );
  return out;
};

console.error(`partite: ${GAMES}, profondità: ${DEPTH}`);
const games = await pool(Array.from({ length: GAMES }, (_, g) => g), generateGame);
const samples = games.flat();
console.error(`posizioni campionate: ${samples.length}`);
const rows = (await pool(samples, analyse)).flat();
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(rows));

// % di partite in cui, in almeno un momento campionato, il miglior uso vale ≥ soglia sulla miglior mossa.
const perGame = (list: Row[], threshold: number) => {
  const byGame = new Map<number, boolean>();
  for (const r of list) byGame.set(r.game, (byGame.get(r.game) ?? false) || (r.best !== null && r.best - r.baseline >= threshold));
  return Math.round((100 * [...byGame.values()].filter(Boolean).length) / byGame.size);
};
const summary = IDS.map((id) => {
  const list = rows.filter((r) => r.ability === id);
  return { carta: id, 'forte %': perGame(list, 200), 'utile %': perGame(list, 50), 'disponibile %': Math.round((100 * list.filter((r) => r.best !== null).length) / list.length) };
}).sort((a, b) => b['forte %'] - a['forte %']);
console.table(summary);
console.error('fascia sana di "forte %": 10–35');
for (const e of engines) e.dispose();
console.error('fatto');
