import { describe, expect, it } from 'vitest';
import { discepoli, discepoliFromFen } from '../src/shared/discepoli.ts';
import { initialExtraState } from '../src/shared/discepoli-types.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';

describe('motore Discepoli', () => {
  it('parte dalla posizione classica con lo stato abilità vuoto', () => {
    const position = discepoli.initial();
    expect(position.turn).toBe('white');
    expect(position.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toBe(true);
    expect(position.extra).toEqual(initialExtraState());
  });

  it('fissa le abilità scelte deduplicando, tagliando a 3 e scartando id sconosciuti', () => {
    const position = discepoli.initial();
    const withChoices = position.withChosenAbilities!('white', [
      'rivolta',
      'rivolta',
      'ronin',
      'purga-purga',
      'al-patibolo',
      'non-esiste' as AbilityId,
    ]);
    expect(withChoices.extra!.abilities.white.chosen).toEqual(['rivolta', 'ronin', 'purga-purga']);
    expect(withChoices.extra!.abilities.black.chosen).toEqual([]);
  });

  it('non calcola bersagli né esegue abilità non scelte o già usate', () => {
    const base = discepoli.initial();
    expect(base.abilityTargets!('purga-purga')).toEqual([]);
    expect(base.playAction!({ kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } })).toBeNull();

    const chosen = base.withChosenAbilities!('white', ['purga-purga']);
    expect(chosen.abilityTargets!('purga-purga')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);

    const used = chosen.playAction!({ kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } })!;
    expect(used.position.abilityTargets!('purga-purga')).toEqual([]);
    expect(used.position.playAction!({ kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'a' } })).toBeNull();
  });

  it('playAction delega a play() per le mosse normali', () => {
    const position = discepoli.initial();
    expect(position.playAction!({ kind: 'move', uci: 'e2e4' })?.san).toBe('e4');
    expect(position.playAction!({ kind: 'move', uci: 'spazzatura' })).toBeNull();
  });

  it('Purga Purga rimuove i pedoni di un file e passa il turno', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['purga-purga'];
    const position = discepoliFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', extra)!;
    const played = position.playAction!({ kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } })!;
    expect(played.label).toBe('Purga Purga — file e, 2 pedoni rimossi');
    expect(played.position.fen).toBe('rnbqkbnr/pppp1ppp/8/8/8/8/PPPP1PPP/RNBQKBNR b - - 0 1');
    expect(played.position.extra!.abilities.white.used).toEqual(['purga-purga']);
  });

  it('Rivolta avanza da 1 a 3 pedoni propri scelti, mai più di 3', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['rivolta'];
    const position = discepoliFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', extra)!;
    expect(position.abilityTargets!('rivolta')).toEqual(
      expect.arrayContaining(['a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2']),
    );

    expect(
      position.playAction!({ kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['a2', 'b2', 'c2', 'd2'] } }),
    ).toBeNull();
    expect(
      position.playAction!({ kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['a2', 'a2'] } }),
    ).toBeNull();
    expect(
      position.playAction!({ kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['a3'] } }),
    ).toBeNull();

    const played = position.playAction!({
      kind: 'ability',
      id: 'rivolta',
      payload: { type: 'squares', squares: ['a2', 'b2', 'c2'] },
    })!;
    expect(played.label).toBe('Rivolta — 3 pedoni avanzati');
    expect(played.position.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/PPP5/3PPPPP/RNBQKBNR')).toBe(true);
  });

  it('Comunicato in maiuscolo retrocede i pedoni avversari e mostra l\'anteprima', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['comunicato-in-maiuscolo'];
    const position = discepoliFromFen('4k3/8/8/4p3/8/8/8/4K3 w - - 0 1', extra)!;
    expect(position.abilityPreview!()).toEqual({ 'comunicato-in-maiuscolo': 1 });
    const played = position.playAction!({ kind: 'ability', id: 'comunicato-in-maiuscolo', payload: { type: 'none' } })!;
    expect(played.label).toBe('Comunicato in maiuscolo — 1 pedoni avversari retrocessi');
    expect(played.position.fen.startsWith('4k3/8/4p3/8/8/8/8/4K3')).toBe(true);
  });

  it('Al patibolo esegue solo un pedone avversario adiacente a una torre, mai sugli angoli ZEN', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['al-patibolo'];
    const position = discepoliFromFen('4k3/8/8/8/8/8/p7/1R2K3 w - - 0 1', extra)!;
    expect(position.abilityTargets!('al-patibolo')).toEqual(['a2']);
    expect(position.playAction!({ kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'a1' } })).toBeNull();
    const played = position.playAction!({ kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'a2' } })!;
    expect(played.label).toBe('Al patibolo — pedone eseguito su a2');
    expect(played.position.fen.startsWith('4k3/8/8/8/8/8/8/1R2K3')).toBe(true);
  });

  it('Al patibolo è vietato se lascerebbe il nero senza mosse e senza scacco (stallo collaterale)', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['al-patibolo'];
    const position = discepoliFromFen('7k/p7/1R4Q1/8/8/8/8/4K3 w - - 0 1', extra)!;
    expect(position.abilityTargets!('al-patibolo')).toEqual([]);
    expect(position.playAction!({ kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'a7' } })).toBeNull();
  });

  it('Fuori dai piedi! respinge i pezzi avversari adiacenti alla donna', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['fuori-dai-piedi'];
    const position = discepoliFromFen('4k3/8/8/4n3/4Q3/8/8/4K3 w - - 0 1', extra)!;
    const played = position.playAction!({ kind: 'ability', id: 'fuori-dai-piedi', payload: { type: 'none' } })!;
    expect(played.label).toBe('Fuori dai piedi! — 1 pezzi avversari respinti');
    expect(played.position.fen.startsWith('4k3/8/4n3/8/4Q3/8/8/4K3')).toBe(true);
  });

  it('Fuori dai piedi! è vietato se lascerebbe il nero senza mosse e senza scacco (stallo collaterale)', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['fuori-dai-piedi'];
    const position = discepoliFromFen('7k/5Q2/4p3/8/3P4/8/8/K7 w - - 0 1', extra)!;
    expect(position.abilityAvailable!('fuori-dai-piedi')).toBe(false);
    expect(position.playAction!({ kind: 'ability', id: 'fuori-dai-piedi', payload: { type: 'none' } })).toBeNull();
  });

  it('Il governo fantoccio è caduto scambia due pezzi propri, mai il re né gli angoli ZEN', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['governo-fantoccio'];
    const position = discepoliFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', extra)!;
    expect(position.abilityTargets!('governo-fantoccio')).not.toContain('a1');
    expect(
      position.playAction!({ kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'e1', b: 'd1' } }),
    ).toBeNull();
    const played = position.playAction!({
      kind: 'ability',
      id: 'governo-fantoccio',
      payload: { type: 'squarePair', a: 'b1', b: 'c1' },
    })!;
    expect(played.label).toBe('Il governo fantoccio è caduto — scambio b1 / c1');
    expect(played.position.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RBNQKBNR')).toBe(true);
  });

  it('Ronin fa rinascere un pezzo proprio catturato, mai la donna o il re', () => {
    const extra = initialExtraState();
    extra.abilities.black.chosen = ['ronin'];
    const position = discepoliFromFen('4k3/8/8/4n3/3P4/8/8/4K3 w - - 0 1', extra)!;

    const capture = position.play('d4e5')!;
    expect(capture.capture).toBe(true);
    const afterCapture = capture.position;
    expect(afterCapture.extra!.capturedOwn.black).toEqual(['knight']);
    expect(afterCapture.abilityPreview!()).toEqual({ ronin: 1 });

    expect(afterCapture.playAction!({ kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'queen', square: 'd7' } })).toBeNull();

    const targets = afterCapture.abilityTargets!('ronin');
    expect(targets).toEqual(expect.arrayContaining(['a7', 'd7', 'h7']));

    const played = afterCapture.playAction!({
      kind: 'ability',
      id: 'ronin',
      payload: { type: 'roleAndSquare', role: 'knight', square: 'd7' },
    })!;
    expect(played.label).toBe('Ronin — rinasce come pedone su d7');
    expect(played.position.extra!.capturedOwn.black).toEqual([]);
    expect(played.position.fen.startsWith('4k3/3p4/8')).toBe(true);
  });

  it('Manda la mappa muove una torre in linea retta oltre un solo pezzo intermedio', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['manda-la-mappa'];
    const position = discepoliFromFen('4k3/8/8/n7/8/P7/8/R3K3 w - - 0 1', extra)!;
    const targets = position.abilityTargets!('manda-la-mappa');
    expect(targets).toEqual(expect.arrayContaining(['a2', 'a4', 'a5']));
    expect(targets).not.toContain('a3');
    expect(targets).not.toContain('a6');

    const played = position.playAction!({ kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'a5' } })!;
    expect(played.label).toBe('Manda la mappa — torre su a5');
    expect(played.position.fen.startsWith('4k3/8/8/R7/8/P7/8/4K3')).toBe(true);
    expect(played.position.extra!.capturedOwn.black).toEqual(['knight']);
  });

  it('Manda la mappa non può mai catturare o attraversare un angolo ZEN', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['manda-la-mappa'];
    const position = discepoliFromFen('4k2n/8/8/8/8/8/8/4K2R w - - 0 1', extra)!;
    expect(position.abilityTargets!('manda-la-mappa')).not.toContain('h8');
    expect(position.playAction!({ kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'h8' } })).toBeNull();
  });

  it('Ban evasion fa doppio salto di cavallo, cattura solo con il secondo salto', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['ban-evasion'];
    const position = discepoliFromFen('4k3/8/8/8/3n4/8/8/N3K3 w - - 0 1', extra)!;
    expect(position.abilityTargets!('ban-evasion')).not.toContain('e1');

    const played = position.playAction!({
      kind: 'ability',
      id: 'ban-evasion',
      payload: { type: 'squares', squares: ['a1', 'b3', 'd4'] },
    })!;
    expect(played.label).toBe('Ban evasion — doppio salto su d4');
    expect(played.position.fen.startsWith('4k3/8/8/8/3N4/8/8/4K3')).toBe(true);
    expect(played.position.extra!.capturedOwn.black).toEqual(['knight']);

    expect(
      position.playAction!({
        kind: 'ability',
        id: 'ban-evasion',
        payload: { type: 'squares', squares: ['a1', 'c2', 'e1'] },
      }),
    ).toBeNull();
  });

  it('Ban evasion rifiuta un salto intermedio su casa occupata', () => {
    const extra = initialExtraState();
    extra.abilities.white.chosen = ['ban-evasion'];
    const position = discepoliFromFen('4k3/8/8/8/3n4/1P6/8/N3K3 w - - 0 1', extra)!;
    expect(
      position.playAction!({
        kind: 'ability',
        id: 'ban-evasion',
        payload: { type: 'squares', squares: ['a1', 'b3', 'd4'] },
      }),
    ).toBeNull();
  });

  it('rifiuta un FEN non valido', () => {
    expect(discepoliFromFen('non un fen')).toBeNull();
  });
});
