import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, evaluateGameAchievements, evaluatePuzzleAchievements } from '../src/client/achievements.ts';
import { ABILITY_CALLOUTS, calloutPhraseFor } from '../src/client/callouts.tsx';
import { emptyProfile, exportProfileJson, favoriteCharacterId, parseProfileBackup, recordGameOutcome } from '../src/client/profile.ts';
import { classifyMoments, cpToWhiteShare, formatEval } from '../src/client/review.ts';
import { ABILITIES, ABILITY_PAYLOAD_KIND } from '../src/shared/abilities/index.ts';
import { isEcoAbility, type AbilityId, type BaseAbilityId } from '../src/shared/discepoli-types.ts';
import { discepoli } from '../src/shared/discepoli.ts';
import { makePgn } from '../src/shared/pgn.ts';
import { replay } from '../src/shared/variant.ts';

describe('Profilo locale, 29 Traguardi, Recap Brillante e Callout', () => {
  it('tutti e 29 i Traguardi hanno ID unici e file SVG realmente presenti su disco', () => {
    expect(ACHIEVEMENTS).toHaveLength(29);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(29);
    for (const a of ACHIEVEMENTS) {
      expect(a.badgeUrl).toBe(`/badges/${a.id}.svg`);
      expect(existsSync(join(process.cwd(), 'src/client/public', a.badgeUrl))).toBe(true);
    }
  });

  it('recordGameOutcome è idempotente su gameId e calcola serie, abilità e Discepolo preferito', () => {
    const p0 = emptyProfile();
    const { profile: p1, added: a1 } = recordGameOutcome(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: true,
        vsBot: true,
        botLevel: 6,
        outcome: 'win',
        abilitiesUsed: ['cannonata', 'purga-purga'],
      },
      p0,
    );
    expect(a1).toBe(true);
    expect(p1.modes.discepoli.won).toBe(1);
    expect(p1.modes.caos.won).toBe(1);
    expect(p1.modes.bot.won).toBe(1);
    expect(p1.bestStreak).toBe(1);
    expect(p1.botLevelsBeaten).toEqual([6]);
    expect(favoriteCharacterId(p1)).toBeTruthy();

    // Duplicato ignorato
    const { added: a2 } = recordGameOutcome(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: true,
        vsBot: true,
        botLevel: 6,
        outcome: 'win',
        abilitiesUsed: ['cannonata'],
      },
      p1,
    );
    expect(a2).toBe(false);

    // Default maxBotLevel è 6: livello 4 non sblocca bot-maestro, livello 6 sì
    const earnedLvl4 = evaluateGameAchievements({
      won: true,
      variant: 'discepoli',
      chaos: false,
      vsBot: true,
      botLevel: 4,
      abilitiesPlayed: ['cannonata', 'linciaggio'],
      drawsUsed: 0,
      profile: p1,
    });
    expect(earnedLvl4).not.toContain('bot-maestro');
    expect(earnedLvl4).toContain('cannonata');
    expect(earnedLvl4).toContain('linciaggio');

    const earned = evaluateGameAchievements({
      won: true,
      variant: 'discepoli',
      chaos: true,
      vsBot: true,
      botLevel: 6,
      abilitiesPlayed: ['purga-purga', 'al-patibolo', 'colpo-di-stato'],
      drawsUsed: 5,
      profile: p1,
    });
    expect(earned).toContain('prima-vittoria');
    expect(earned).toContain('vittoria-discepoli');
    expect(earned).toContain('vittoria-caos');
    expect(earned).toContain('bot-maestro');
    expect(earned).toContain('purga-matto');
    expect(earned).toContain('colpo-di-stato');
    expect(earned).toContain('mano-piena');
  });

  it('evaluatePuzzleAchievements sblocca enigma-risolto e tempesta-10', () => {
    const p = emptyProfile();
    p.puzzlesSolved.push('mappa-matto-corridoio');
    p.stormBest = 12;
    expect(evaluatePuzzleAchievements(p)).toEqual(['enigma-risolto', 'tempesta-10']);
  });

  it('tutte e 18 le abilità base hanno una battuta dedicata, payloadKind condiviso e le carte Eco usano il prefisso Eco', () => {
    const baseIds = (Object.keys(ABILITIES) as AbilityId[]).filter((id): id is BaseAbilityId => !isEcoAbility(id));
    expect(baseIds).toHaveLength(18);
    for (const id of baseIds) {
      expect(ABILITY_CALLOUTS[id]?.length).toBeGreaterThan(4);
      expect(ABILITY_PAYLOAD_KIND[id]).toBeTruthy();
    }
    expect(calloutPhraseFor('rivolta-eco')).toMatch(/^Eco · /);
  });

  it('makePgn include header Variant/Chaos e commenti Abilità per Discepoli (P2-7)', () => {
    const pgn = makePgn({
      names: { white: 'Anna', black: 'Bruno' },
      sans: ['e4', '--', 'Nf3'],
      labels: [null, 'Purga Purga — colonna e', null],
      result: { winner: 'white', reason: 'checkmate' },
      createdAt: Date.UTC(2026, 10, 30),
      tcId: '5+3',
      initialMs: 300_000,
      incrementMs: 3_000,
      variant: 'discepoli',
      chaos: 'scacco-doppio',
    });
    expect(pgn).toContain('[Variant "Discepoli"]');
    expect(pgn).toContain('[Chaos "scacco-doppio"]');
    expect(pgn).toContain('-- { Abilità: Purga Purga — colonna e }');
  });

  it('classifyMoments rileva errore grave (blunder) e mossa migliore', () => {
    const rep = replay(discepoli, ['e2e4', 'e7e5', 'd1h5', 'b8c6'])!;
    const moments = classifyMoments(rep.positions, ['e2e4', 'e7e5', 'd1h5', 'b8c6'], rep.plays, [20, 30, 20, -250, -450]);
    expect(moments.some((m) => m.kind === 'blunder' && m.ply === 3)).toBe(true);
    expect(moments.some((m) => m.kind === 'best' && m.ply === 4)).toBe(true);
  });

  it('formatEval e cpToWhiteShare gestiscono vantaggi, parità e matti (P3-2)', () => {
    expect(formatEval(0)).toBe('0.0');
    expect(formatEval(145)).toBe('+1.4');
    expect(formatEval(-230)).toBe('-2.3');
    expect(formatEval(29_997)).toBe('+M3');
    expect(formatEval(-29_998)).toBe('-M2');
    expect(formatEval(null)).toBe('—');
    expect(cpToWhiteShare(0)).toBeCloseTo(0.5, 2);
    expect(cpToWhiteShare(29_999)).toBe(1);
    expect(cpToWhiteShare(-29_999)).toBe(0);
    expect(cpToWhiteShare(600)).toBeGreaterThan(0.8);
  });

  it('exportProfileJson e parseProfileBackup validano e ripristinano il profilo (P3-4)', () => {
    const { profile } = recordGameOutcome(
      {
        gameId: 'g-backup',
        variant: 'discepoli',
        chaos: false,
        vsBot: false,
        outcome: 'win',
        abilitiesUsed: ['cannonata'],
      },
      emptyProfile(),
    );
    const raw = exportProfileJson(profile, { 'prima-vittoria': 1700000000000 }, 'Nico');
    const parsed = parseProfileBackup(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.name).toBe('Nico');
      expect(parsed.data.profile.modes.discepoli.won).toBe(1);
      expect(parsed.data.profile.abilities.cannonata).toEqual({ used: 1, won: 1 });
      expect(parsed.data.achievements['prima-vittoria']).toBe(1700000000000);
    }
    expect(parseProfileBackup('{non-json').ok).toBe(false);
    expect(parseProfileBackup(JSON.stringify({ version: 99 })).ok).toBe(false);
  });
});
