## Riepilogo

<!-- Descrivi brevemente cosa cambia questa PR e quale problema/miglioramento affronta (es. P0-1, P1-5). -->

## Bot Responsabile (Organigramma Team)

Seleziona il bot primario (e gli eventuali co-bot) in base a [`teams/teams.json`](../teams/teams.json):

- [ ] **MausBot 👑** — Capo di gabinetto (`Claude Opus 5.5`)
- [ ] **Scintilla** — Sviluppatore Game Feel e Suono (`Claude Sonnet 5`)
- [ ] **Officina** — Sviluppatore Frontend (UX scacchiera e interazioni) (`Claude Sonnet 5`)
- [ ] **Scout** — Analista Prodotto e Ricerca (`Claude Opus 5.5`)
- [ ] **Bugfix** — QA e Risoluzione Bug (`Claude Sonnet 5.5`)
- [ ] **Regole** — Game Designer e Motore Regole (`Claude Sonnet 5.5`)
- [ ] **Grafico** — Grafico e Illustratore SVG (`Claude Opus 5.5`)
- [ ] **UI/UX Designer** — Designer UI/UX (`Claude Sonnet 5.5`)
- [ ] **Cantiere** — Sviluppatore Full-Stack (`Claude Sonnet 5.5`)

## Checklist di Verifica

- [ ] I commit includono il trailer `Bot: <Nome>` (o tag `[Nome]`/`(Nome)`) per l'attribuzione automatica.
- [ ] `npm run typecheck` passa senza errori.
- [ ] `npm test` passa senza errori (inclusi nuovi test di regressione se applicabile).
- [ ] `npm run build` completa correttamente.
- [ ] `npm run schema:check` risulta aggiornato (oppure è stato eseguito `npm run schema:update`).
- [ ] Se la PR modifica client o server runtime, è stato verificato `npm run e2e` dopo `npm run build`.
