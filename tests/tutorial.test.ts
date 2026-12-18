import { describe, expect, it } from 'vitest';
import { banEvasionPaths } from '../src/shared/abilities/ban-evasion.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { extraDrawTriggers } from '../src/shared/caos.ts';
import { isZenCorner } from '../src/shared/geometry.ts';
import { buildLessonPosition, judgeLessonAction, LESSONS } from '../src/shared/tutorial.ts';

const pratiche = LESSONS.filter((l) => l.practice);

describe('tutorial: lezioni interattive verificate sul motore', () => {
  it('ha da 8 a 10 lezioni con id unici e almeno 5 pratiche', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(8);
    expect(LESSONS.length).toBeLessThanOrEqual(10);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(pratiche.length).toBeGreaterThanOrEqual(5);
  });

  for (const lesson of pratiche) {
    const setup = lesson.practice!;
    it(`${lesson.id}: la soluzione canonica è accettata dal motore`, () => {
      const verdict = judgeLessonAction(setup, setup.solution);
      expect(verdict.kind).toBe('correct');
      expect(setup.accept(setup.solution)).toBe(true);
    });

    it(`${lesson.id}: la posizione è valida e le carte sono in mano`, () => {
      const pos = buildLessonPosition(setup);
      expect(pos.turn).toBe(setup.color);
      expect(pos.extra?.abilities[setup.color].hand).toEqual(setup.hand);
    });
  }

  it('Al patibolo: entrambi i pedoni adiacenti sono bersagli accettati, nessun altro', () => {
    const setup = LESSONS.find((l) => l.id === 'un-bersaglio')!.practice!;
    const pos = buildLessonPosition(setup);
    expect(pos.abilityTargets!('al-patibolo').sort()).toEqual(['f7', 'g7']);
    for (const square of ['f7', 'g7']) {
      expect(judgeLessonAction(setup, { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square } }).kind).toBe('correct');
    }
  });

  it('Purga Purga sulla colonna giusta dà matto, su un’altra colonna è sbagliata', () => {
    const setup = LESSONS.find((l) => l.id === 'colonna')!.practice!;
    const giusta = judgeLessonAction(setup, setup.solution);
    expect(giusta.kind === 'correct' && giusta.after?.outcome()?.reason).toBe('checkmate');
    expect(judgeLessonAction(setup, { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'a' } }).kind).toBe('wrong');
  });

  it('Fuori dai piedi respinge i pedoni adiacenti', () => {
    const setup = LESSONS.find((l) => l.id === 'carte-immediate')!.practice!;
    const verdict = judgeLessonAction(setup, setup.solution);
    expect(verdict.kind).toBe('correct');
    if (verdict.kind === 'correct') expect(verdict.after!.fen.split(' ')[0]).toBe('4k3/8/3p1p2/8/3Q4/8/8/4K3');
  });

  it('stallo collaterale: Purga sulla colonna D è rifiutata dal motore, un’altra colonna è legale', () => {
    const setup = LESSONS.find((l) => l.id === 'stallo')!.practice!;
    const pos = buildLessonPosition(setup);
    expect(pos.playAction!(setup.solution)).toBeNull();
    expect(pos.playAction!({ kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'h' } })).not.toBeNull();
    expect(judgeLessonAction(setup, setup.solution).kind).toBe('correct');
    expect(judgeLessonAction(setup, { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'h' } }).kind).toBe('wrong');
  });

  it('Santuario ZEN: a1/h8 sono angoli ZEN e nel Caos la mossa su a1 fa pescare', () => {
    expect(isZenCorner('a1')).toBe(true);
    expect(isZenCorner('h8')).toBe(true);
    expect(extraDrawTriggers('santuario-zen', { to: 'a1', capture: false, firstCapture: false, ownMoveNumber: 1 })).toBe(1);
    const setup = LESSONS.find((l) => l.id === 'santuario-zen')!.practice!;
    expect(judgeLessonAction(setup, setup.solution).kind).toBe('correct');
    expect(judgeLessonAction(setup, { kind: 'move', uci: 'd1d2' }).kind).toBe('wrong');
  });

  it('Ban evasion (nuova regola): il Cavallo cattura solo pedoni e non dà scacco col secondo salto', () => {
    const setup = LESSONS.find((l) => l.id === 'doppio-salto')!.practice!;
    // percorsi validi della lezione: finiscono su f7 (fork) passando da g5 o d6
    const paths = banEvasionPaths(setup.fen, 'white').filter(([, , f]) => f === 'f7');
    expect(paths.map(([, m]) => m).sort()).toEqual(['d6', 'g5']);
    // Donna o Torre nera in f7: il secondo salto non può catturarle
    for (const piece of ['q', 'r']) {
      const paths = banEvasionPaths(`3r3r/5${piece}2/8/8/4N3/8/k7/4K3 w - - 0 1`, 'white');
      expect(paths.some(([, , f]) => f === 'f7')).toBe(false);
    }
    // Re nero in e6: il Cavallo (e3) non può fermarsi su nessuna casa da cui lo attaccherebbe
    const conRe = banEvasionPaths('8/8/4k3/8/8/4N3/8/4K3 w - - 0 1', 'white');
    for (const [, , f] of conRe) expect(['d8', 'f8', 'c7', 'g7', 'c5', 'g5', 'd4', 'f4']).not.toContain(f);
    expect(ABILITIES['ban-evasion'].text).toContain('non può dare scacco');
    expect(ABILITIES['ban-evasion'].text).toContain('solo un pedone');
  });
});
