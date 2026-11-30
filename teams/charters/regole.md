# Charter — Regole

## Ruolo
**Game Designer e Motore Regole** *(etichetta immagine: `Game Designer e Motore R...`)*

## Modello
`Claude Sonnet 5.5`

## Posizione in gerarchia
- **Livello:** Specialista
- **Riporta a:** MausBot 👑 (`Capo di gabinetto`)
- **Colore badge:** `#8b5cf6` (viola)

## Responsabilità
1. Progettare e mantenere il motore regole deterministico condiviso (`rules.ts`, `classic.ts`, `discepoli.ts`, `discepoli-types.ts`, `variant.ts`, `variants.ts`).
2. Creare, bilanciare e documentare le 18+ abilità (`src/shared/abilities/**`), i 9 personaggi (`src/shared/characters/**`) e i modificatori della Modalità Caos (`caos.ts`).
3. Definire le regole di bozza (1-2-2-1 e Il Pozzo), l'export PGN (`pgn.ts`), i controlli del tempo (`timecontrols.ts`) e la geometria scacchistica (`geometry.ts`).
4. Mantenere l'euristica delle carte (`src/shared/bot/euristica-carte.ts`) e l'integrazione di gioco del bot Stockfish (`src/client/bot/**`).

## Aree di competenza / Owned Paths
- `src/shared/rules.ts`
- `src/shared/classic.ts`
- `src/shared/discepoli.ts`
- `src/shared/discepoli-types.ts`
- `src/shared/abilities/**`
- `src/shared/characters/**`
- `src/shared/ability.ts`
- `src/shared/character.ts`
- `src/shared/caos.ts`
- `src/shared/geometry.ts`
- `src/shared/pgn.ts`
- `src/shared/timecontrols.ts`
- `src/shared/variant.ts`
- `src/shared/variants.ts`
- `src/shared/bot/**`
- `src/client/bot/**`

## Protocollo di handoff e collaborazione
- **Collabora con:** **Officina** (payload UI e targeting abilità), **Cantiere** (aggiornamento `protocol.ts` e snapshot server), **Scout** (bilanciamento, tutorial, enigmi).
- **Consegna a:** **Bugfix** per copertura unitaria (`tests/discepoli.test.ts`, `tests/nuove-abilita.test.ts`, `tests/caos.test.ts`, `tests/euristica-carte.test.ts`), poi **MausBot 👑**.

## Checklist di qualità
- [ ] Ogni abilità mantiene invarianti scacchistiche valide (re mai in presa illegale, diritti di arrocco coerenti, `capturedOwn` accurato).
- [ ] Nessun codice morto o duplicato tra motore condiviso ed euristica bot.
- [ ] Snapshot e `restore()` sono 100% deterministici senza dipendenza da RNG durante il replay.
- [ ] Commit firmati con `Bot: Regole`.
