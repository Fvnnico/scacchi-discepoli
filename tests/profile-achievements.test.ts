import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_IDS,
  evaluateEndGameAchievements,
  evaluateInGameAchievements,
  loadAchievements,
  unlockAchievement,
  unlockAchievements,
} from '../src/client/achievements.ts';
import {
  applyGameToProfile,
  createEmptyProfile,
  favoriteCharacterId,
  recordGameResult,
  winRatePercent,
  type StorageLike,
} from '../src/client/profile.ts';
import { classifyGameMoves, materialBalanceWhite, type PlyEvalInput } from '../src/client/bot/review.ts';
import { makePgn } from '../src/shared/pgn.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';

const memoryStorage = (): StorageLike => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
};

describe('Profilo locale (profile.ts)', () => {
  it('registra una partita una sola volta per game.id e aggiorna KPI, serie e bot battuti', () => {
    const store = memoryStorage();
    const first = recordGameResult(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: false,
        botLevel: 3,
        outcome: 'win',
        abilitiesPlayed: ['purga-purga', 'manda-la-mappa'],
      },
      store,
      1000,
    );
    expect(first.recorded).toBe(true);
    expect(first.profile.totalGames).toBe(1);
    expect(first.profile.wins).toBe(1);
    expect(first.profile.currentStreak).toBe(1);
    expect(first.profile.bestStreak).toBe(1);
    expect(first.profile.byMode.bot.wins).toBe(1);
    expect(first.profile.botLevelsBeaten).toEqual([3]);
    expect(first.profile.abilities['purga-purga']).toEqual({ games: 1, wins: 1, uses: 1 });

    // Duplicato sullo stesso game.id ignorato
    const dup = recordGameResult(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: false,
        botLevel: 3,
        outcome: 'win',
        abilitiesPlayed: ['purga-purga'],
      },
      store,
      2000,
    );
    expect(dup.recorded).toBe(false);
    expect(dup.profile.totalGames).toBe(1);
  });

  it('calcola serie migliore, percentuale vittorie e Discepolo preferito', () => {
    let p = createEmptyProfile();
    p = applyGameToProfile(p, {
      gameId: 'a1',
      variant: 'discepoli',
      chaos: false,
      botLevel: null,
      outcome: 'win',
      abilitiesPlayed: ['ronin'],
    }).profile;
    p = applyGameToProfile(p, {
      gameId: 'a2',
      variant: 'discepoli',
      chaos: true,
      botLevel: null,
      outcome: 'win',
      abilitiesPlayed: ['ronin', 'rivolta'],
    }).profile;
    p = applyGameToProfile(p, {
      gameId: 'a3',
      variant: 'classic',
      chaos: false,
      botLevel: null,
      outcome: 'loss',
      abilitiesPlayed: [],
    }).profile;

    expect(p.totalGames).toBe(3);
    expect(p.wins).toBe(2);
    expect(p.losses).toBe(1);
    expect(p.currentStreak).toBe(0);
    expect(p.bestStreak).toBe(2);
    expect(winRatePercent(p.wins, p.totalGames)).toBe(67);
    expect(favoriteCharacterId(p)).toBe('looping');
  });
});

describe('20 Traguardi del Codex (achievements.ts)', () => {
  it('espone esattamente i 20 ID concordati', () => {
    expect(ACHIEVEMENT_IDS).toHaveLength(20);
    expect(ACHIEVEMENTS).toHaveLength(20);
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(20);
  });

  it('rileva trigger in partita, fine partita, serie, bot, collezionista e hook enigma/tempesta', () => {
    const store = memoryStorage();
    const inGame = evaluateInGameAchievements({
      handCount: 5,
      abilitiesPlayed: [
        'ban-evasion',
        'ronin',
        'al-patibolo',
        'manda-la-mappa',
        'comunicato-in-maiuscolo',
        'governo-fantoccio',
        'fuori-dai-piedi',
        'rivolta',
      ],
      promotedPawn: true,
    });
    expect(inGame).toEqual(
      expect.arrayContaining([
        'mano-piena',
        'ban-evasion-tris',
        'ronin-ritorno',
        'patibolo-reale',
        'mappa-sorpresa',
        'comunicato-urlato',
        'fantoccio-tattico',
        'fuori-dai-piedi',
        'rivolta-promozione',
      ]),
    );

    const all9: AbilityId[] = [
      'purga-purga',
      'fuori-dai-piedi',
      'al-patibolo',
      'governo-fantoccio',
      'ronin',
      'rivolta',
      'comunicato-in-maiuscolo',
      'manda-la-mappa',
      'ban-evasion',
    ];
    let profile = createEmptyProfile();
    for (let i = 0; i < 5; i += 1) {
      profile = applyGameToProfile(profile, {
        gameId: `streak-${i}`,
        variant: 'discepoli',
        chaos: true,
        botLevel: 5,
        outcome: 'win',
        abilitiesPlayed: all9,
      }).profile;
    }

    const endGame = evaluateEndGameAchievements({
      variant: 'discepoli',
      chaos: true,
      botLevel: 5,
      outcome: 'win',
      reason: 'checkmate',
      abilitiesPlayed: ['purga-purga'],
      promotedPawn: false,
      handCount: 2,
      profile,
    });
    expect(endGame).toEqual(
      expect.arrayContaining([
        'prima-vittoria',
        'vittoria-discepoli',
        'vittoria-caos',
        'purga-matto',
        'serie-3',
        'serie-5',
        'bot-battuto',
        'bot-maestro',
        'collezionista-carte',
      ]),
    );

    // Salvataggio e hook per enigma-risolto / tempesta-10
    expect(unlockAchievements(['prima-vittoria'], store, 5000)).toEqual(['prima-vittoria']);
    expect(unlockAchievements(['prima-vittoria'], store, 6000)).toEqual([]);
    expect(unlockAchievement('enigma-risolto', store, 7000)).toBe(true);
    expect(unlockAchievement('tempesta-10', store, 8000)).toBe(true);
    const loaded = loadAchievements(store);
    expect(loaded['prima-vittoria']).toBe(5000);
    expect(loaded['enigma-risolto']).toBe(7000);
    expect(loaded['tempesta-10']).toBe(8000);
  });
});

describe('Classificazione Recap (‼ Brillante, errori, carta decisiva) e PGN', () => {
  it('identifica mossa ‼ Brillante, errore grave ?? e carta abilità decisiva', () => {
    // Bianco sacrifica una Torre (5 punti) ma ottiene +350 cp
    const fenBeforeSac = 'r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1';
    const fenAfterSac = 'r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/4K2R b Kkq - 0 1';
    expect(materialBalanceWhite(fenBeforeSac)).toBe(0);
    expect(materialBalanceWhite(fenAfterSac)).toBe(-5);

    const entries: PlyEvalInput[] = [
      {
        plyIndex: 1,
        mover: 'white',
        san: 'Rxe7+',
        label: null,
        fenBefore: fenBeforeSac,
        fenAfter: fenAfterSac,
        evalBeforeWhiteCp: 100,
        evalAfterWhiteCp: 350,
      },
      {
        plyIndex: 2,
        mover: 'black',
        san: 'Kf8',
        label: null,
        fenBefore: fenAfterSac,
        fenAfter: fenAfterSac,
        evalBeforeWhiteCp: 350,
        evalAfterWhiteCp: 720,
      },
      {
        plyIndex: 3,
        mover: 'white',
        san: 'Purga',
        label: 'Purga Purga',
        fenBefore: fenAfterSac,
        fenAfter: fenAfterSac,
        evalBeforeWhiteCp: 720,
        evalAfterWhiteCp: 1100,
      },
    ];

    const recap = classifyGameMoves(entries, 'white');
    expect(recap.brilliant?.plyIndex).toBe(1);
    expect(recap.brilliant?.badge).toBe('‼');
    expect(recap.decisiveAbility?.plyIndex).toBe(3);
    expect(recap.byColor.black.blunder?.badge).toBe('??');
    expect(recap.byColor.black.blunder?.plyIndex).toBe(2);
  });

  it('genera PGN valido con intestazioni e mosse', () => {
    const pgn = makePgn({
      names: { white: 'Alice', black: 'Bob' },
      sans: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'],
      result: { winner: 'white', reason: 'checkmate' },
      createdAt: Date.UTC(2026, 10, 30),
      tcId: '5+3',
      initialMs: 300_000,
      incrementMs: 3_000,
    });
    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('[Black "Bob"]');
    expect(pgn).toContain('[Result "1-0"]');
    expect(pgn).toContain('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  });
});
