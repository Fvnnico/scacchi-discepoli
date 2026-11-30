import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { MAX_DRAWS_PER_PLAYER } from '../shared/discepoli-types.ts';
import { characterArtUrl } from './pieceIdentity.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';

const REGOLE: { titolo: string; testo: string }[] = [
  { titolo: 'Bozza 1-2-2-1', testo: 'Prima di giocare scegliete 3 abilità a testa su 18 (o 3 offerte casuali a turno nella modalità Il Pozzo), a serpentina: 1, 2, 2, 1. Hai 30 secondi per scelta, poi pesca il caso.' },
  { titolo: 'Carte in mano', testo: 'Le 3 scelte sono la tua mano iniziale. Ogni abilità usata è una carta che si consuma; i doppioni si giocano uno alla volta.' },
  { titolo: `Pescata su scacco (max ${MAX_DRAWS_PER_PLAYER})`, testo: `Ogni scacco che dai ti fa pescare 1 carta casuale dal mazzo delle 18, fino a ${MAX_DRAWS_PER_PLAYER} pescate a testa.` },
  { titolo: 'Mano nascosta', testo: "L'avversario vede solo quante carte hai e quante pescate hai usato, mai quali." },
  { titolo: 'Angoli ZEN', testo: 'Le case a1 e h8 sono angoli ZEN: nessuna abilità può usarle come bersaglio o destinazione.' },
  { titolo: 'Niente stallo collaterale', testo: "Nessuna abilità può mandare l'avversario in stallo: se lo farebbe, non è giocabile." },
];

export const CodexButton = ({ class: cls = 'ghost' }: { class?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class={cls} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
        ? Regole
      </button>
      {open ? <CodexDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
};

const CodexDialog = ({ onClose }: { onClose(): void }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="codex-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div class="codex" role="dialog" aria-modal="true" aria-label="Codex dei Discepoli">
        <header class="codex-head">
          <h2>Codex dei Discepoli</h2>
          <button ref={closeRef} class="ghost" type="button" onClick={onClose} aria-label="Chiudi il Codex">
            ✕
          </button>
        </header>
        <div class="codex-body">
          <section class="codex-rules">
            <h3>Regole</h3>
            <ul>
              {REGOLE.map((r) => (
                <li key={r.titolo}>
                  <b>{r.titolo}.</b> {r.testo}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>I 9 personaggi</h3>
            <div class="codex-grid">
              {Object.values(CHARACTERS).map((c) => {
                const nome = c.nameByColor ? `${c.nameByColor.white} / ${c.nameByColor.black}` : c.name;
                return (
                  <article class="codex-card" key={c.id}>
                    <div class="portrait">
                      <img src={characterArtUrl('white', c.role, c.pair)} alt="" />
                    </div>
                    <p class="name">{nome}</p>
                    <p class="role">{NOME_RUOLO[c.role] ?? c.role}</p>
                    {c.abilityIds.map((aid) => (
                      <p class="ability" key={aid}>
                        <b>{NOME_ABILITA[aid]}:</b> {ABILITIES[aid]?.text}
                      </p>
                    ))}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
