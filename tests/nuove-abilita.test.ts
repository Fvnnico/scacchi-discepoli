import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { CHARACTERS } from '../src/shared/characters/index.ts';
import { CHAOS_IDS } from '../src/shared/caos.ts';
import { initialExtraState, type AbilityId } from '../src/shared/discepoli-types.ts';
import { discepoliFromFen, pairChoices } from '../src/shared/discepoli.ts';
import { Game } from '../src/server/game.ts';

const withHand = (fen: string, hand: AbilityId[]) => {
  const extra = initialExtraState();
  extra.abilities.white.chosen = [...hand];
  extra.abilities.white.hand = [...hand];
  return discepoliFromFen(fen, extra)!;
};

describe('9 nuove seconde abilità (18 totali)', () => {
  it('ogni personaggio ha 2 abilità registrate in ABILITIES', () => {
    for (const c of Object.values(CHARACTERS)) {
      expect(c.abilityIds).toHaveLength(2);
      for (const id of c.abilityIds) expect(ABILITIES[id]).toBeDefined();
    }
  });

  it('Colpo di stato scambia il re con un pezzo proprio, il pedone solo se non finisce in 1ª/8ª traversa', () => {
    const pos = withHand('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1', ['colpo-di-stato']);
    // a1 è angolo ZEN quindi escluso; usiamo una torre su d1
    const pos2 = withHand('4k3/8/8/8/8/8/4P3/3RK3 w - - 0 1', ['colpo-di-stato']);
    expect(pos2.abilityTargets!('colpo-di-stato')).toEqual(['d1']);
    const played = pos2.playAction!({ kind: 'ability', id: 'colpo-di-stato', payload: { type: 'square', square: 'd1' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('3KR3');
    expect(pos.abilityTargets!('colpo-di-stato')).toEqual([]);
    const pawn = withHand('4k3/8/8/8/3P4/4K3/8/8 w - - 0 1', ['colpo-di-stato']);
    expect(pawn.abilityTargets!('colpo-di-stato')).toEqual(['d4']);
    const swapped = pawn.playAction!({ kind: 'ability', id: 'colpo-di-stato', payload: { type: 'square', square: 'd4' } });
    expect(swapped!.position.fen.split(' ')[0]).toBe('4k3/8/8/8/3K4/4P3/8/8');
  });

  it('Raggio di Pippo elimina i primi pedoni avversari nelle 8 direzioni', () => {
    const pos = withHand('4k3/3p4/8/8/1p1Q1p2/8/8/4K3 w - - 0 1', ['raggio-di-pippo']);
    expect(pos.abilityPreview!()['raggio-di-pippo']).toBe(3);
    const played = pos.playAction!({ kind: 'ability', id: 'raggio-di-pippo', payload: { type: 'none' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen.split(' ')[0]).toBe('4k3/8/8/8/3Q4/8/8/4K3');
  });

  it('Cannonata elimina un pedone avversario oltre 1 schermo senza muovere la torre', () => {
    const pos = withHand('4k3/3p4/8/3P4/8/8/8/3RK3 w - - 0 1', ['cannonata']);
    expect(pos.abilityTargets!('cannonata')).toEqual(['d7']);
    const played = pos.playAction!({ kind: 'ability', id: 'cannonata', payload: { type: 'square', square: 'd7' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen.split(' ')[0]).toBe('4k3/8/8/3P4/8/8/8/3RK3');
    expect(withHand('4k3/3n4/8/3P4/8/8/8/3RK3 w - - 0 1', ['cannonata']).abilityTargets!('cannonata')).toEqual([]);
  });

  it('Degradazione trasforma un cavallo/alfiere avversario entro 2 case dalla torre in pedone', () => {
    const pos = withHand('4k3/8/8/3Rn3/8/8/8/4K3 w - - 0 1', ['degradazione']);
    expect(pos.abilityTargets!('degradazione')).toEqual(['e5']);
    const played = pos.playAction!({ kind: 'ability', id: 'degradazione', payload: { type: 'square', square: 'e5' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('3Rp3');
    expect(withHand('4k3/8/8/3R1b2/8/8/8/4K3 w - - 0 1', ['degradazione']).abilityTargets!('degradazione')).toEqual(['f5']);
    expect(withHand('4k3/8/8/3R2b1/8/8/8/4K3 w - - 0 1', ['degradazione']).abilityTargets!('degradazione')).toEqual([]);
  });

  it('Cambio di colore sposta un alfiere di 1 casa ortogonale, anche catturando (non re né donna)', () => {
    const pos = withHand('4k3/8/8/8/3B4/8/8/4K3 w - - 0 1', ['cambio-di-colore']);
    const played = pos.playAction!({ kind: 'ability', id: 'cambio-di-colore', payload: { type: 'squarePair', a: 'd4', b: 'd5' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('3B4/8/8/8/4K3');
    const capture = withHand('4k3/8/8/3n4/2qB4/8/8/4K3 w - - 0 1', ['cambio-di-colore']);
    const taken = capture.playAction!({ kind: 'ability', id: 'cambio-di-colore', payload: { type: 'squarePair', a: 'd4', b: 'd5' } });
    expect(taken!.position.fen.split(' ')[0]).toBe('4k3/8/8/3B4/2q5/8/8/4K3');
    expect(taken!.position.extra!.capturedOwn.black).toEqual(['knight']);
    expect(capture.playAction!({ kind: 'ability', id: 'cambio-di-colore', payload: { type: 'squarePair', a: 'd4', b: 'c4' } })).toBeNull();
  });

  it('Elezioni anticipate promuove ad alfiere un pedone sulla 5ª o 6ª traversa', () => {
    const pos = withHand('4k3/8/3P4/8/8/8/8/4K3 w - - 0 1', ['elezioni-anticipate']);
    expect(pos.abilityTargets!('elezioni-anticipate')).toEqual(['d6']);
    const played = pos.playAction!({ kind: 'ability', id: 'elezioni-anticipate', payload: { type: 'square', square: 'd6' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('3B4');
    expect(withHand('4k3/8/8/2P5/1P6/8/8/4K3 w - - 0 1', ['elezioni-anticipate']).abilityTargets!('elezioni-anticipate')).toEqual(['c5']);
  });

  it('Alt account scambia un proprio cavallo con un cavallo avversario', () => {
    const pos = withHand('4k3/8/5n2/8/8/2N5/8/4K3 w - - 0 1', ['alt-account']);
    const played = pos.playAction!({ kind: 'ability', id: 'alt-account', payload: { type: 'squarePair', a: 'c3', b: 'f6' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen.split(' ')[0]).toBe('4k3/8/5N2/8/8/2n5/8/4K3');
  });

  it('Ricomincia da capo riporta un pezzo avversario su una sua casa di partenza libera', () => {
    const pos = withHand('4k3/8/8/8/4n3/8/8/4K3 w - - 0 1', ['ricomincia-da-capo']);
    const played = pos.playAction!({ kind: 'ability', id: 'ricomincia-da-capo', payload: { type: 'squarePair', a: 'e4', b: 'g8' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('4k1n1');
    const own = withHand('4k3/8/8/8/4N3/8/8/4K3 w - - 0 1', ['ricomincia-da-capo']);
    expect(own.playAction!({ kind: 'ability', id: 'ricomincia-da-capo', payload: { type: 'squarePair', a: 'e4', b: 'g1' } })).toBeNull();
    const queen = withHand('4k3/8/8/8/4q3/8/8/4K3 w - - 0 1', ['ricomincia-da-capo']);
    expect(queen.abilityTargets!('ricomincia-da-capo')).toEqual([]);
  });

  it('Linciaggio cattura di lato un pezzo avversario non difeso sulla stessa traversa', () => {
    const pos = withHand('4k3/8/8/3Pn3/8/8/8/4K3 w - - 0 1', ['linciaggio']);
    const played = pos.playAction!({ kind: 'ability', id: 'linciaggio', payload: { type: 'squarePair', a: 'd5', b: 'e5' } });
    expect(played).not.toBeNull();
    expect(played!.position.fen).toContain('4P3');
    const defended = withHand('4k3/8/5p2/3Pn3/8/8/8/4K3 w - - 0 1', ['linciaggio']);
    expect(defended.abilityTargets!('linciaggio')).toEqual([]);
    expect(defended.playAction!({ kind: 'ability', id: 'linciaggio', payload: { type: 'squarePair', a: 'd5', b: 'e5' } })).toBeNull();
  });

  it('pairChoices propone solo seconde case valide, in qualsiasi ordine di clic', () => {
    const governo = withHand('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', ['governo-fantoccio']);
    const fromB1 = pairChoices(governo, 'governo-fantoccio', 'b1');
    expect(fromB1.has('d1')).toBe(true);
    expect(fromB1.has('f1')).toBe(false);
    expect(fromB1.has('d2')).toBe(false); // il pedone finirebbe in 1ª traversa
    const cambio = withHand('4k3/8/8/8/3B4/8/8/4K3 w - - 0 1', ['cambio-di-colore']);
    expect(pairChoices(cambio, 'cambio-di-colore', 'd5').get('d4')).toEqual({ type: 'squarePair', a: 'd4', b: 'd5' });
  });

  it('vietato stallo collaterale anche con le nuove abilità (Cannonata)', () => {
    // Re nero in h8 ha solo il pedone in a7 come mossa; Cannonata lo eliminerebbe lasciando stallo.
    const pos = withHand('7k/p7/5QK1/p7/P7/8/8/R7 w - - 0 1', ['cannonata']);
    // Torre in a1, schermo in a4, bersaglio a5 (non blocca re) vs qui verifichiamo con re in stallo se eliminato unico pezzo mobile:
    const stall = withHand('7k/p7/6Q1/8/P7/8/8/R3K3 w - - 0 1', ['cannonata']);
    // Se eliminasse a7 il nero in h8 avrebbe h7/g8/g7 coperti da Qg6 -> stallo
    expect(stall.playAction!({ kind: 'ability', id: 'cannonata', payload: { type: 'square', square: 'a7' } })).toBeNull();
  });
});

describe('Bozza Arena "Il Pozzo" e Carte Eco', () => {
  it('Il Pozzo offre 3 carte per turno e accumula le 2 scartate visibili', () => {
    let now = 1_000_000;
    const game = new Game({ id: 'pozzo0001', createdAt: now, variantId: 'discepoli', theme: 'discepoli', tcId: '5+3', visibility: 'public', chaos: null, draftMode: 'pozzo' });
    game.seat('white', 'Anna', 'tw', now);
    game.seat('black', 'Bruno', 'tb', now);
    const v0 = game.viewFor('white', now);
    expect(v0.status).toBe('draft');
    expect(v0.draft?.mode).toBe('pozzo');
    expect(v0.draft?.available).toHaveLength(3);
    const pick0 = v0.draft!.available[0]!;
    expect(game.draftPick('white', pick0, now)).toBeNull();
    const v1 = game.viewFor('black', now);
    expect(v1.draft?.discarded).toHaveLength(2);
    expect(v1.draft?.available).toHaveLength(3);
  });

  it('Carte Eco non è più nel pool attivo della Modalità Caos', () => {
    expect(CHAOS_IDS).not.toContain('carte-eco');
    expect(CHAOS_IDS).toHaveLength(7);
  });
});
