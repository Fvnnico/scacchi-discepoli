import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, evaluateGameAchievements, evaluatePuzzleAchievements } from '../src/client/achievements.ts';
import { ABILITY_CALLOUTS, calloutPhraseFor } from '../src/client/callouts.tsx';
import { emptyProfile, favoriteCharacterId, recordGameOutcome } from '../src/client/profile.ts';
import { classifyMoments } from '../src/client/review.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { isEcoAbility, type AbilityId, type BaseAbilityId } from '../src/shared/discepoli-types.ts';
import { discepoli } from '../src/shared/discepoli.ts';
import { replay } from '../src/shared/variant.ts';

describe('Profilo locale, 20 Traguardi, Recap Brillante e Callout', () => {
  it('tutti e 20 i Traguardi hanno ID unici e path SVG validi', () => {
    expect(ACHIEVEMENTS).toHaveLength(20);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(20);
    for (const a of ACHIEVEMENTS) expect(a.badgeUrl).toBe(`/badges/${a.id}.svg`);
  });

  it('recordGameOutcome è idempotente su gameId e calcola serie, abilità e Discepolo preferito', () => {
    const p0 = emptyProfile();
    const { profile: p1, added: a1 } = recordGameOutcome(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: true,
        vsBot: true,
        botLevel: 4,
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
    expect(p1.botLevelsBeaten).toEqual([4]);
    expect(favoriteCharacterId(p1)).toBeTruthy();

    // Duplicato ignorato
    const { added: a2 } = recordGameOutcome(
      {
        gameId: 'g1',
        variant: 'discepoli',
        chaos: true,
        vsBot: true,
        botLevel: 4,
        outcome: 'win',
        abilitiesUsed: ['cannonata'],
      },
      p1,
    );
    expect(a2).toBe(false);

    const earned = evaluateGameAchievements({
      won: true,
      variant: 'discepoli',
      chaos: true,
      vsBot: true,
      botLevel: 4,
      maxBotLevel: 4,
      abilitiesPlayed: ['purga-purga', 'al-patibolo'],
      drawsUsed: 5,
      profile: p1,
    });
    expect(earned).toContain('prima-vittoria');
    expect(earned).toContain('vittoria-discepoli');
    expect(earned).toContain('vittoria-caos');
    expect(earned).toContain('bot-maestro');
    expect(earned).toContain('purga-matto');
    expect(earned).toContain('mano-piena');
  });

  it('evaluatePuzzleAchievements sblocca enigma-risolto e tempesta-10', () => {
    const p = emptyProfile();
    p.puzzlesSolved.push('mappa-matto-corridoio');
    p.stormBest = 12;
    expect(evaluatePuzzleAchievements(p)).toEqual(['enigma-risolto', 'tempesta-10']);
  });

  it('tutte e 18 le abilità base hanno una battuta dedicata e le carte Eco usano il prefisso Eco', () => {
    const baseIds = (Object.keys(ABILITIES) as AbilityId[]).filter((id): id is BaseAbilityId => !isEcoAbility(id));
    expect(baseIds).toHaveLength(18);
    for (const id of baseIds) {
      expect(ABILITY_CALLOUTS[id]?.length).toBeGreaterThan(4);
    }
    expect(calloutPhraseFor('rivolta-eco')).toMatch(/^Eco · /);
  });

  it('classifyMoments rileva errore grave (blunder) e mossa migliore', () => {
    const rep = replay(discepoli, ['e2e4', 'e7e5', 'd1h5', 'b8c6'])!;
    const moments = classifyMoments(rep.positions, ['e2e4', 'e7e5', 'd1h5', 'b8c6'], rep.plays, [20, 30, 20, -250, -450]);
    expect(moments.some((m) => m.kind === 'blunder' && m.ply === 3)).toBe(true);
    expect(moments.some((m) => m.kind === 'best' && m.ply === 4)).toBe(true);
  });
});
