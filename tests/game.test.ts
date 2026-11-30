import { describe, expect, it, vi } from 'vitest';
import { ABANDON_MS, DRAFT_PICK_MS, EMPTY_ROOM_CLOSE_MS, WAITING_EMPTY_CLOSE_MS, Game } from '../src/server/game.ts';
import { classicFromFen } from '../src/shared/classic.ts';
import { discepoliFromFen } from '../src/shared/discepoli.ts';
import { initialExtraState } from '../src/shared/discepoli-types.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { fakeClock, newGame, play } from './helpers.ts';
import type { Clock } from './helpers.ts';

const newDiscepoli = (clock = fakeClock(), id = 'bbbbbbbbb'): Game => {
  const game = new Game({ id, variantId: 'discepoli', theme: 'classico', tcId: '10+0', createdAt: clock.now() });
  game.join('Anna', 'token-white', clock.now());
  game.join('Bruno', 'token-black', clock.now());
  return game;
};

const foolsMate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

describe('partita', () => {
  it('aspetta il secondo giocatore e poi comincia', () => {
    const clock = fakeClock();
    const game = new Game({ id: 'aaaaaaaaa', variantId: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private', createdAt: clock.now() });
    expect(game.status()).toBe('waiting');
    expect(game.openSeat()).toBe('white');
    expect(game.join('Anna', 'token-white', clock.now())).toBe('white');
    expect(game.openSeat()).toBe('black');
    expect(game.join('Bruno', 'token-black', clock.now())).toBe('black');
    expect(game.status()).toBe('playing');
    expect(game.openSeat()).toBeNull();
    expect(game.join('Carla', 'token-altro', clock.now())).toBeNull();
  });

  it('rifiuta nomi vuoti', () => {
    const clock = fakeClock();
    const game = new Game({ id: 'aaaaaaaaa', variantId: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private', createdAt: clock.now() });
    expect(game.join('   ', 'token-white', clock.now())).toBeNull();
  });

  it('gioca solo le mosse legali, e solo al proprio turno', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.move('black', 'e7e5', clock.now())).toBe('non_e_il_tuo_turno');
    expect(game.move('white', 'e2e5', clock.now())).toBe('mossa_illegale');
    expect(game.move('white', 'e2e4', clock.now())).toBeNull();
    expect(game.sans).toEqual(['e4']);
    expect(game.turn).toBe('black');
    expect(game.move('white', 'd2d4', clock.now())).toBe('non_e_il_tuo_turno');
  });

  it('chiude la partita per matto', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, foolsMate, clock);
    expect(game.status()).toBe('ended');
    expect(game.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(game.move('white', 'a2a3', clock.now())).toBe('partita_non_attiva');
  });

  it('chiude la partita per triplice ripetizione', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['g1f3', 'g8f6', 'f3g1', 'f6g8'], clock);
    expect(game.result).toBeNull();
    play(game, ['g1f3', 'g8f6', 'f3g1', 'f6g8'], clock);
    expect(game.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('chiude la partita per la regola delle 50 mosse', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    const position = classicFromFen('4k3/8/8/8/8/8/R7/4K3 w - - 99 1')!;
    game.positions = [position];
    expect(game.move('white', 'a2a3', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: null, reason: 'fifty' });
  });

  it('chiude la partita per tempo scaduto e conta l incremento', () => {
    const clock = fakeClock();
    const game = newGame('3+2', clock);
    clock.advance(60_000);
    expect(game.move('white', 'e2e4', clock.now())).toBeNull();
    expect(game.clocks.white).toBe(180_000 - 60_000 + 2_000);
    clock.advance(180_000);
    expect(game.settle(clock.now())).toBe(true);
    expect(game.result).toEqual({ winner: 'white', reason: 'timeout' });
    expect(game.clocks.black).toBe(0);
  });

  it('dichiara patta quando chi resta senza tempo non puo vincere', () => {
    const clock = fakeClock();
    const game = newGame('3+2', clock);
    game.positions = [classicFromFen('8/8/4k3/8/8/4K3/8/8 b - - 0 1')!];
    clock.advance(200_000);
    expect(game.settle(clock.now())).toBe(true);
    expect(game.result).toEqual({ winner: null, reason: 'timeout_insufficient' });
  });

  it('senza tempo nessuno perde per orologio', () => {
    const clock = fakeClock();
    const game = newGame('none', clock);
    expect(game.clocks.white).toBeNull();
    clock.advance(10 * 60_000);
    expect(game.settle(clock.now())).toBe(false);
    expect(game.result).toBeNull();
  });

  it('segna l abbandono', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.resign('black', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: 'white', reason: 'resign' });
  });

  it('gestisce proposta di patta accettata e rifiutata', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.answerDraw('black', true, clock.now())).toBe('nessuna_proposta');
    expect(game.offerDraw('white', clock.now())).toBeNull();
    expect(game.answerDraw('black', false, clock.now())).toBeNull();
    expect(game.drawOffer).toBeNull();
    game.offerDraw('white', clock.now());
    expect(game.answerDraw('black', true, clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: null, reason: 'agreed' });
  });

  it('annulla una mossa se l avversario accetta', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['e2e4', 'e7e5'], clock);
    expect(game.offerTakeback('white', clock.now())).toBe('annullamento_non_possibile');
    expect(game.offerTakeback('black', clock.now())).toBeNull();
    expect(game.answerTakeback('white', true, clock.now())).toBeNull();
    expect(game.moves).toEqual(['e2e4']);
    expect(game.sans).toEqual(['e4']);
    expect(game.turn).toBe('black');
    play(game, ['e7e5'], clock);
    expect(game.moves).toHaveLength(2);
  });

  it('lascia la mossa quando l annullamento viene rifiutato', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['e2e4'], clock);
    game.offerTakeback('white', clock.now());
    expect(game.answerTakeback('black', false, clock.now())).toBeNull();
    expect(game.moves).toEqual(['e2e4']);
    expect(game.takebackOffer).toBeNull();
  });

  it('permette di rivendicare la vittoria dopo una lunga disconnessione', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('white');
    game.attach('black');
    game.detach('black', clock.now());
    expect(game.claimInMs('white', clock.now())).toBe(ABANDON_MS);
    expect(game.claim('white', clock.now())).toBe('troppo_presto');
    clock.advance(ABANDON_MS);
    expect(game.claimInMs('white', clock.now())).toBe(0);
    expect(game.claim('white', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: 'white', reason: 'abandoned' });
  });

  it('non rivendica se l avversario e tornato', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('black');
    game.detach('black', clock.now());
    clock.advance(ABANDON_MS * 2);
    game.attach('black');
    expect(game.claim('white', clock.now())).toBe('avversario_presente');
    expect(game.claimInMs('white', clock.now())).toBeNull();
  });

  it('chiude automaticamente la stanza dopo 2 minuti se entrambi i giocatori si disconnettono', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('white');
    game.attach('black');

    // Solo il nero si disconnette: il bianco resta online, la stanza NON si chiude da sola.
    game.detach('black', clock.now());
    clock.advance(EMPTY_ROOM_CLOSE_MS + 10_000);
    expect(game.settleAbandoned(clock.now())).toBe(false);
    expect(game.status()).toBe('playing');

    // Ora si disconnette anche il bianco: il conto dei 2 minuti parte da qui.
    game.detach('white', clock.now());
    clock.advance(EMPTY_ROOM_CLOSE_MS - 1_000);
    expect(game.settleAbandoned(clock.now())).toBe(false);
    expect(game.status()).toBe('playing');

    clock.advance(1_000);
    expect(game.settleAbandoned(clock.now())).toBe(true);
    expect(game.status()).toBe('ended');
    expect(game.result).toEqual({ winner: null, reason: 'abandoned' });
  });

  it('chiude una stanza in attesa solo dopo 30 minuti di assenza del creatore', () => {
    const clock = fakeClock();
    const game = new Game({
      id: 'eeeeeeeee',
      variantId: 'discepoli',
      theme: 'discepoli',
      tcId: '5+3',
      visibility: 'public',
      createdAt: clock.now(),
    });
    game.join('Anna', 'token-white', clock.now());
    game.attach('white');
    game.detach('white', clock.now());
    // Dopo i 2 minuti delle partite avviate la stanza in attesa è ancora aperta (il creatore manda il link su WhatsApp).
    clock.advance(EMPTY_ROOM_CLOSE_MS + 60_000);
    expect(game.settleAbandoned(clock.now())).toBe(false);
    expect(game.status()).toBe('waiting');
    clock.advance(WAITING_EMPTY_CLOSE_MS - EMPTY_ROOM_CLOSE_MS - 60_000 - 1);
    expect(game.settleAbandoned(clock.now())).toBe(false);
    clock.advance(1);
    expect(game.settleAbandoned(clock.now())).toBe(true);
    expect(game.status()).toBe('ended');
    expect(game.result).toEqual({ winner: null, reason: 'abandoned' });
  });

  it('racconta la partita senza far trapelare i token', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('white');
    play(game, ['e2e4'], clock);
    const view = game.viewFor('white', clock.now());
    expect(view.seats.white).toEqual({ name: 'Anna', connected: true });
    expect(view.seats.black).toEqual({ name: 'Bruno', connected: false });
    expect(view.you).toBe('white');
    expect(view.sans).toEqual(['e4']);
    expect(view.moves).toEqual(['e2e4']);
    expect(view.tc).toEqual({ id: '10+0', initialMs: 600_000, incrementMs: 0 });
    expect(JSON.stringify(view)).not.toContain('token');
    expect(game.seatOf('token-black')).toBe('black');
    expect(game.seatOf('token-falso')).toBeNull();
  });

  it('mostra l orologio che scorre solo al colore di turno', () => {
    const clock = fakeClock();
    const game = newGame('5+3', clock);
    clock.advance(1_000);
    expect(game.clockOf('white', clock.now())).toBe(299_000);
    expect(game.clockOf('black', clock.now())).toBe(300_000);
  });

  it('prepara la riga per la lobby pubblica solo se la partita non e finita', () => {
    const clock = fakeClock();
    const game = newGame('5+3', clock);
    const room = game.lobbyRoom();
    expect(room).toMatchObject({ id: game.id, variant: 'classic', status: 'playing', plyCount: 0 });
    expect(room.names).toEqual(['Anna', 'Bruno']);

    game.resign('white', clock.now());
    expect(game.status()).toBe('ended');
    expect(() => game.lobbyRoom()).toThrow();
  });

  it('assegna una visibilita di default agli snapshot salvati prima che il campo esistesse', () => {
    const clock = fakeClock();
    const discepoli = new Game({
      id: 'bbbbbbbbb',
      variantId: 'discepoli',
      theme: 'discepoli',
      tcId: '5+3',
      visibility: 'public',
      createdAt: clock.now(),
    });
    const snapshotSenzaVisibilita = { ...discepoli.snapshot() } as Record<string, unknown>;
    delete snapshotSenzaVisibilita.visibility;
    const restoredDiscepoli = Game.restore(snapshotSenzaVisibilita as never);
    expect(restoredDiscepoli.visibility).toBe('public');

    const classica = newGame('5+3', clock, 'ccccccccc');
    const snapshotClassica = { ...classica.snapshot() } as Record<string, unknown>;
    delete snapshotClassica.visibility;
    const restoredClassica = Game.restore(snapshotClassica as never);
    expect(restoredClassica.visibility).toBe('private');
  });
});

describe('bozza delle abilità (Discepoli)', () => {
  it('comincia una bozza alternata 1-2-2-1 quando si siedono due giocatori', () => {
    const clock = fakeClock();
    const game = newDiscepoli(clock);
    expect(game.status()).toBe('draft');
    expect(game.clockOf('white', clock.now())).toBe(600_000);
    const view = game.viewFor('white', clock.now());
    expect(view.draft?.order).toEqual(['white', 'black', 'black', 'white', 'white', 'black']);
    expect(view.draft?.index).toBe(0);
    expect(view.draft?.turn).toBe('white');
    expect(view.draft?.available).toHaveLength(18);
    expect(view.draft?.chosen).toEqual({ white: [], black: [] });
    expect(view.draft?.deadline).toBe(clock.now() + DRAFT_PICK_MS);
  });

  it('rifiuta scelte fuori turno o già prese, e avvia la partita a bozza completa', () => {
    const clock = fakeClock();
    const game = newDiscepoli(clock);

    expect(game.draftPick('black', 'ronin', clock.now())).toBe('non_e_il_tuo_turno');
    expect(game.draftPick('white', 'rivolta', clock.now())).toBeNull();
    expect(game.draftPick('white', 'purga-purga', clock.now())).toBe('non_e_il_tuo_turno');
    expect(game.draftPick('black', 'rivolta', clock.now())).toBe('abilita_non_disponibile');
    expect(game.draftPick('black', 'ronin', clock.now())).toBeNull();
    expect(game.draftPick('black', 'comunicato-in-maiuscolo', clock.now())).toBeNull();
    expect(game.status()).toBe('draft');
    expect(game.draftPick('white', 'purga-purga', clock.now())).toBeNull();
    expect(game.draftPick('white', 'al-patibolo', clock.now())).toBeNull();
    expect(game.status()).toBe('draft');
    expect(game.draftPick('black', 'governo-fantoccio', clock.now())).toBeNull();

    expect(game.status()).toBe('playing');
    expect(game.draftAvailable()).toHaveLength(12);
    expect(game.draftAvailable()).not.toContain('rivolta');
    expect(game.draftAvailable()).not.toContain('ronin');
    expect(game.draftAvailable()).toContain('ban-evasion');
    expect(game.draftAvailable()).toContain('cannonata');
    const view = game.viewFor(null, clock.now());
    expect(view.draft).toBeUndefined();
    expect(view.extra?.abilities.white.chosen).toEqual(['rivolta', 'purga-purga', 'al-patibolo']);
    expect(view.extra?.abilities.black.chosen).toEqual(['ronin', 'comunicato-in-maiuscolo', 'governo-fantoccio']);
    expect(game.clocks.white).toBe(600_000);
  });

  it('pesca a caso se il tempo per scegliere scade', () => {
    const clock = fakeClock();
    const game = newDiscepoli(clock);
    clock.advance(DRAFT_PICK_MS);
    expect(game.settleDraft(clock.now())).toBe(true);
    expect(game.draftChosen.white).toHaveLength(1);
    expect(game.settleDraft(clock.now())).toBe(false);

    expect(game.draftPick('black', game.draftAvailable()[0]!, clock.now())).toBeNull();
    expect(game.draftChosen.black).toHaveLength(1);
  });

  it('con DISCEPOLI_AUTO_DRAFT completa la bozza all istante con scelte deterministiche', async () => {
    vi.resetModules();
    process.env.DISCEPOLI_AUTO_DRAFT = '1';
    try {
      const { Game: AutoDraftGame } = await import('../src/server/game.ts');
      const clock = fakeClock();
      const game = new AutoDraftGame({ id: 'ccccccccc', variantId: 'discepoli', theme: 'classico', tcId: '10+0', createdAt: clock.now() });
      game.join('Anna', 'token-white', clock.now());
      game.join('Bruno', 'token-black', clock.now());
      expect(game.status()).toBe('playing');
      const view = game.viewFor(null, clock.now());
      expect(view.extra?.abilities.white.chosen).toEqual(['rivolta', 'purga-purga', 'al-patibolo']);
      expect(view.extra?.abilities.black.chosen).toEqual(['ronin', 'comunicato-in-maiuscolo', 'governo-fantoccio']);
    } finally {
      delete process.env.DISCEPOLI_AUTO_DRAFT;
      vi.resetModules();
    }
  });
});

const completeDraft = (game: Game, clock: Clock): void => {
  while (game.status() === 'draft') {
    const draft = game.viewFor(null, clock.now()).draft!;
    expect(game.draftPick(draft.turn, draft.available[0]!, clock.now())).toBeNull();
  }
};

describe('carte abilità pescate dando scacco', () => {
  const POOL = Object.keys(ABILITIES) as AbilityId[];

  it('chi dà scacco pesca una carta a caso dal mazzo, fino al tetto di 5 pescate', () => {
    const clock = fakeClock();
    const game = new Game({
      id: 'ddddddddd',
      variantId: 'discepoli',
      theme: 'classico',
      tcId: '10+0',
      createdAt: clock.now(),
      rng: () => 0,
    });
    game.join('Anna', 'token-white', clock.now());
    game.join('Bruno', 'token-black', clock.now());
    completeDraft(game, clock);

    // Il bianco ha già pescato 4 volte (gliene resta una), per testare anche il tetto.
    const extra = initialExtraState();
    extra.abilities.white = { chosen: [], hand: ['rivolta', 'rivolta', 'rivolta', 'rivolta'], drawsUsed: 4, lastDrawn: null };
    game.positions = [discepoliFromFen('4k3/7p/8/8/8/8/8/R3K2R w - - 0 1', extra)!];

    // Torre a1-a8: scacco lungo l'ottava traversa. Quinta (e ultima) pescata consentita.
    expect(game.move('white', 'a1a8', clock.now())).toBeNull();
    expect(game.draws[0]).toBe(POOL[0]);
    expect(game.position.extra!.abilities.white.drawsUsed).toBe(5);
    expect(game.position.extra!.abilities.white.hand).toHaveLength(5);
    expect(game.position.extra!.abilities.white.lastDrawn).toBe(POOL[0]);

    // Il nero scappa dallo scacco: nessuna pescata (non ha dato scacco).
    expect(game.move('black', 'e8e7', clock.now())).toBeNull();
    expect(game.draws[1]).toBeNull();

    // Il bianco dà scacco di nuovo, ma ha già esaurito le 5 pescate: niente carta in più.
    expect(game.move('white', 'h1h7', clock.now())).toBeNull();
    expect(game.draws[2]).toBeNull();
    expect(game.position.extra!.abilities.white.drawsUsed).toBe(5);
    expect(game.position.extra!.abilities.white.hand).toHaveLength(5);
  });

  it('nasconde all avversario la mano e l ultima pescata, mostrando solo il conteggio', () => {
    const clock = fakeClock();
    const game = newDiscepoli(clock);
    completeDraft(game, clock);

    const whiteState = game.position.extra!.abilities.white;
    // Nessuno dei due ha scelto 'fuori-dai-piedi' in bozza: se trapela, è solo dalla pescata segreta.
    whiteState.hand.push('fuori-dai-piedi');
    whiteState.drawsUsed = 1;
    whiteState.lastDrawn = 'fuori-dai-piedi';

    const ownView = game.viewFor('white', clock.now());
    expect(ownView.extra!.abilities.white.hand).toEqual(whiteState.hand);
    expect(ownView.extra!.abilities.white.lastDrawn).toBe('fuori-dai-piedi');
    expect(ownView.extra!.abilities.white.handCount).toBe(whiteState.hand.length);
    expect(ownView.abilityPreview).toBeDefined();

    const opponentView = game.viewFor('black', clock.now());
    expect(opponentView.extra!.abilities.white.hand).toBeUndefined();
    expect(opponentView.extra!.abilities.white.lastDrawn).toBeUndefined();
    expect(opponentView.extra!.abilities.white.handCount).toBe(whiteState.hand.length);
    expect(opponentView.abilityPreview).toBeUndefined();
    expect(JSON.stringify(opponentView)).not.toContain('fuori-dai-piedi');

    const spectatorView = game.viewFor(null, clock.now());
    expect(spectatorView.extra!.abilities.white.hand).toBeUndefined();
    expect(spectatorView.abilityPreview).toBeUndefined();
  });
});
