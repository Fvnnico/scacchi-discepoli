import { describe, expect, it } from 'vitest';
import {
  candidateAbilities,
  chooseBotAction,
  isEngineSafeFen,
  legalUcis,
  materialBalance,
  pickDraftAbility,
} from '../src/client/bot/heuristic.ts';
import { BOT_LEVELS, getBotLevel } from '../src/client/bot/levels.ts';
import { planBotTurn } from '../src/client/bot/turn.ts';
import {
  parseBestMove,
  parseScore,
  UciEngine,
  type EngineTransport,
  type SearchEngine,
  type SearchOptions,
} from '../src/client/bot/uci.ts';
import { classic } from '../src/shared/classic.ts';
import { discepoli, discepoliFromFen } from '../src/shared/discepoli.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';
import type { GameView } from '../src/shared/protocol.ts';

/** Motore finto: registra i comandi UCI e risponde come Stockfish. */
const fakeTransport = (respond: (command: string, reply: (line: string) => void) => void) => {
  const sent: string[] = [];
  const transport: EngineTransport = {
    onmessage: null,
    postMessage: (command) => {
      sent.push(command);
      queueMicrotask(() => respond(command, (line) => transport.onmessage?.(line)));
    },
    terminate: () => undefined,
  };
  return { transport, sent };
};

const standardReplies = (best: string, cp = 25) => (command: string, reply: (line: string) => void) => {
  if (command === 'uci') {
    reply('id name Stockfish 19');
    reply('uciok');
  } else if (command === 'isready') reply('readyok');
  else if (command.startsWith('go')) {
    reply(`info depth 5 score cp ${cp - 10} pv ${best}`);
    reply(`info depth 6 score cp ${cp} pv ${best}`);
    reply(`bestmove ${best} ponder e7e5`);
  }
};

describe('adattatore UCI', () => {
  it('legge valutazioni e bestmove', () => {
    expect(parseScore('info depth 9 score cp -34 nodes 1')).toBe(-34);
    expect(parseScore('info depth 9 score mate 3 pv a1a2')).toBe(29_997);
    expect(parseScore('info depth 9 score mate -2 pv a1a2')).toBe(-29_998);
    expect(parseScore('info string NNUE')).toBeNull();
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info depth 3')).toBeUndefined();
  });

  it('fa l’handshake, applica le opzioni e cerca con searchmoves', async () => {
    const { transport, sent } = fakeTransport(standardReplies('e2e4'));
    const engine = new UciEngine(transport, { 'Skill Level': 7 });
    const result = await engine.search({ fen: 'startfen', searchMoves: ['e2e4', 'd2d4'], depth: 6, movetimeMs: 200 });
    expect(result).toEqual({ move: 'e2e4', scoreCp: 25 });
    expect(sent).toEqual([
      'uci',
      'setoption name Skill Level value 7',
      'isready',
      'position fen startfen',
      'go depth 6 movetime 200 searchmoves e2e4 d2d4',
    ]);
  });

  it('esegue le ricerche una alla volta, in ordine', async () => {
    const { transport, sent } = fakeTransport(standardReplies('d2d4'));
    const engine = new UciEngine(transport);
    const [a, b] = await Promise.all([engine.search({ fen: 'uno', depth: 1 }), engine.search({ fen: 'due', depth: 1 })]);
    expect(a.move).toBe('d2d4');
    expect(b.move).toBe('d2d4');
    const positions = sent.filter((c) => c.startsWith('position'));
    expect(positions).toEqual(['position fen uno', 'position fen due']);
    expect(sent.indexOf('go depth 1')).toBeLessThan(sent.indexOf('position fen due'));
  });

  it('ignora le valutazioni lowerbound/upperbound e dopo dispose non cerca più', async () => {
    const { transport } = fakeTransport((command, reply) => {
      standardReplies('a2a3')(command, reply);
      if (command.startsWith('go')) return;
    });
    const engine = new UciEngine(transport);
    await engine.search({ fen: 'x', depth: 1 });
    engine.dispose();
    await expect(engine.search({ fen: 'x', depth: 1 })).resolves.toEqual({ move: null, scoreCp: null });
  });
});

describe('livelli del bot', () => {
  it('ci sono almeno 5 livelli crescenti per forza', () => {
    expect(BOT_LEVELS.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < BOT_LEVELS.length; i += 1) {
      expect(BOT_LEVELS[i]!.skill).toBeGreaterThan(BOT_LEVELS[i - 1]!.skill);
      expect(BOT_LEVELS[i]!.movetimeMs).toBeGreaterThan(BOT_LEVELS[i - 1]!.movetimeMs);
    }
    expect(getBotLevel(99).id).toBe(3);
  });
});

/** Motore programmabile: risponde in base alla posizione cercata. */
const scriptedEngine = (
  onSearch: (options: SearchOptions) => { move: string | null; scoreCp: number | null },
): SearchEngine & { calls: SearchOptions[] } => {
  const calls: SearchOptions[] = [];
  return {
    calls,
    search: async (options) => {
      calls.push(options);
      return onSearch(options);
    },
  };
};

const level = getBotLevel(5);
const always = () => 0; // rng deterministico: la carta viene sempre presa in considerazione

describe('euristica del bot', () => {
  it('Classica: gioca la mossa migliore di Stockfish, ristretta alle mosse legali', async () => {
    const position = classic.initial();
    const engine = scriptedEngine(() => ({ move: 'e2e4', scoreCp: 30 }));
    const choice = await chooseBotAction({ position, color: 'white', hand: [], level, engine, rng: always });
    expect(choice).toEqual({ kind: 'move', uci: 'e2e4' });
    expect(engine.calls).toHaveLength(1);
    expect(engine.calls[0]!.searchMoves).toContain('g1f3');
    expect(engine.calls[0]!.searchMoves).toHaveLength(20);
  });

  it('se il motore risponde una mossa non legale, ripiega su una mossa legale', async () => {
    const position = classic.initial();
    const engine = scriptedEngine(() => ({ move: 'e2e5', scoreCp: 0 }));
    const choice = await chooseBotAction({ position, color: 'white', hand: [], level, engine, rng: always });
    expect(choice?.kind).toBe('move');
    expect(legalUcis(position)).toContain(choice!.kind === 'move' ? choice!.uci : '');
  });

  it('include le promozioni tra le mosse legali', () => {
    const position = classic.initial();
    expect(legalUcis(position)).not.toContain('e7e8q');
    const promo = discepoliFromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1', discepoli.initial().extra!);
    expect(legalUcis(promo!)).toEqual(expect.arrayContaining(['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']));
  });

  it('Discepoli: gioca una carta solo se la valutazione supera la mossa migliore della soglia', async () => {
    const white = discepoli.initial().withChosenAbilities!('white', ['purga-purga']);
    const position = white.drawCard!('white', 'purga-purga')!;
    const hand: AbilityId[] = ['purga-purga'];
    // dopo la carta tocca al nero: il motore valuta per il nero, quindi un cp molto negativo = ottimo per il bianco
    const good = scriptedEngine((options) =>
      options.searchMoves ? { move: 'e2e4', scoreCp: 20 } : { move: 'e7e5', scoreCp: -300 },
    );
    const played = await chooseBotAction({ position, color: 'white', hand, level, engine: good, rng: always });
    expect(played?.kind).toBe('ability');
    expect(played).toMatchObject({ id: 'purga-purga', payload: { type: 'file' } });

    const meh = scriptedEngine((options) =>
      options.searchMoves ? { move: 'e2e4', scoreCp: 20 } : { move: 'e7e5', scoreCp: -30 },
    );
    const skipped = await chooseBotAction({ position, color: 'white', hand, level, engine: meh, rng: always });
    expect(skipped).toEqual({ kind: 'move', uci: 'e2e4' });
  });

  it('Discepoli: ogni carta viene applicata con il motore regole (bersagli solo legali)', () => {
    const base = discepoli.initial().withChosenAbilities!('white', ['purga-purga', 'ban-evasion', 'rivolta']);
    const position = base
      .drawCard!('white', 'purga-purga')!
      .drawCard!('white', 'ban-evasion')!
      .drawCard!('white', 'rivolta')!;
    const candidates = candidateAbilities(position, 'white', ['purga-purga', 'ban-evasion', 'rivolta'], always);
    expect(candidates.length).toBeGreaterThan(0);
    const types = new Set(candidates.map((c) => c.id));
    expect(types).toEqual(new Set(['purga-purga', 'ban-evasion', 'rivolta']));
    for (const candidate of candidates) {
      const played = position.playAction!({ kind: 'ability', id: candidate.id, payload: candidate.payload });
      expect(played, `${candidate.id} ${JSON.stringify(candidate.payload)}`).not.toBeNull();
    }
  });

  it('non propone mai carte che non ha in mano e salta le posizioni che Stockfish non saprebbe leggere', async () => {
    expect(candidateAbilities(discepoli.initial(), 'white', [])).toEqual([]);
    expect(isEngineSafeFen(classic.initial().fen)).toBe(true);
    expect(isEngineSafeFen('4k3/8/8/8/8/8/8/4Q2K w - - 0 1')).toBe(false); // nero in scacco con il bianco al tratto
    expect(isEngineSafeFen('spazzatura')).toBe(false);
    expect(materialBalance(classic.initial().fen, 'white')).toBe(0);
    expect(materialBalance('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1', 'white')).toBe(900);
    expect(materialBalance('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1', 'black')).toBe(-900);
  });

  it('bozza: sceglie sempre tra le carte disponibili', () => {
    const available: AbilityId[] = ['ronin', 'rivolta'];
    for (let i = 0; i < 20; i += 1) expect(available).toContain(pickDraftAbility(available));
    expect(pickDraftAbility([])).toBeNull();
  });
});

const viewOf = (overrides: Partial<GameView>): GameView => ({
  id: 'aaaaaaaaa',
  variant: 'classic',
  theme: 'classico',
  tc: { id: 'none', initialMs: null, incrementMs: 0 },
  visibility: 'private',
  status: 'playing',
  seats: { white: { name: 'Anna', connected: true }, black: { name: 'Bot', connected: true } },
  you: 'black',
  openSeat: null,
  moves: ['e2e4'],
  sans: ['e4'],
  clocks: { white: null, black: null },
  running: null,
  result: null,
  drawOffer: null,
  takeback: null,
  rematch: { offeredBy: null, nextId: null },
  claimInMs: null,
  createdAt: 0,
  ...overrides,
});

describe('turno del bot', () => {
  const engine = scriptedEngine(() => ({ move: 'e7e5', scoreCp: 10 }));

  it('risponde con una mossa quando tocca a lui, e tace quando tocca all’avversario', async () => {
    expect(await planBotTurn(viewOf({}), 'black', engine, level, always)).toEqual({ t: 'move', uci: 'e7e5' });
    expect(await planBotTurn(viewOf({ moves: [], sans: [] }), 'black', engine, level, always)).toBeNull();
  });

  it('declina la patta, accetta annullamento e rivincita', async () => {
    expect(await planBotTurn(viewOf({ drawOffer: 'white' }), 'black', engine, level)).toEqual({ t: 'draw', a: 'decline' });
    expect(await planBotTurn(viewOf({ takeback: 'white' }), 'black', engine, level)).toEqual({ t: 'takeback', a: 'accept' });
    const ended = viewOf({ status: 'ended', rematch: { offeredBy: 'white', nextId: 'bbbbbbbbb' } });
    expect(await planBotTurn(ended, 'black', engine, level)).toEqual({ t: 'rematch', a: 'accept' });
    expect(await planBotTurn(viewOf({ status: 'ended' }), 'black', engine, level)).toBeNull();
  });

  it('sceglie in bozza quando è il suo turno', async () => {
    const draft = viewOf({
      status: 'draft',
      draft: {
        order: ['white', 'black', 'black', 'white', 'white', 'black'],
        index: 1,
        turn: 'black',
        available: ['ronin', 'rivolta'],
        chosen: { white: ['purga-purga'], black: [] },
        deadline: null,
      },
    });
    const reply = await planBotTurn(draft, 'black', engine, level, always);
    expect(reply).toMatchObject({ t: 'draftPick' });
    const other = viewOf({ ...draft, draft: { ...draft.draft!, turn: 'white' } });
    expect(await planBotTurn(other, 'black', engine, level, always)).toBeNull();
  });

  it('UciEngine rigetta la promessa su errore worker e su timeout di ricerca (P1-4)', async () => {
    const sent: string[] = [];
    const transport: EngineTransport = {
      onmessage: null,
      onerror: null,
      postMessage: (cmd) => {
        sent.push(cmd);
        if (cmd === 'uci') queueMicrotask(() => transport.onmessage?.('uciok'));
        if (cmd === 'isready') queueMicrotask(() => transport.onmessage?.('readyok'));
        // intenzionalmente nessuna risposta bestmove al comando go
      },
      terminate: () => undefined,
    };
    const hanging = new UciEngine(transport, {}, { readyMs: 100, searchMarginMs: 40 });
    await expect(hanging.search({ fen: classic.initial().fen, movetimeMs: 20 })).rejects.toThrow(/Timeout/);
    expect(sent).toContain('stop');

    const crashTransport: EngineTransport = {
      onmessage: null,
      onerror: null,
      postMessage: (cmd) => {
        if (cmd === 'uci') queueMicrotask(() => crashTransport.onerror?.(new Error('WASM OOM')));
      },
      terminate: () => undefined,
    };
    const crashing = new UciEngine(crashTransport, {}, { readyMs: 500 });
    await expect(crashing.ready()).rejects.toThrow(/WASM OOM/);
  });
});
