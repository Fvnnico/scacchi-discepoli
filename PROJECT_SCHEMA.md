# Schema di Progetto — Scacchi dei Discepoli

Questo documento riassume in un unico punto l'organizzazione del **team di 9 bot**, l'architettura del codice, la cronologia dei commit classificata per bot, gli hotspot del repository, lo stato dei test e la sintesi della roadmap di miglioramento.

> Le sezioni delimitate dai marker `<!-- AUTO:*:START -->` … `<!-- AUTO:*:END -->` vengono aggiornate automaticamente da [`scripts/update-project-schema.mjs`](./scripts/update-project-schema.mjs) tramite git hook locale (`npm run hooks:install`) e GitHub Actions (`.github/workflows/update-schema.yml`). La prosa esterna ai marker viene preservata integralmente.

---

## 1. Snapshot del Repository

<!-- AUTO:META:START -->
| Metrica | Valore |
| --- | --- |
| **Branch** | `agy-main` |
| **Ultimo commit codice (HEAD)** | `f626cda` — feat(p3): controllo asset SVG in CI, eval bar e grafico Stockfish post-partita, backup profilo JSON |
| **Data snapshot (ancorata a HEAD)** | `2026-11-30T23:00:05Z` |
| **Commit analizzati** | **76** totali (**51** lavoro, **25** merge) |
| **Codice sorgente, test e script** | **24.464 LOC** su **141** file |
| **Copertura test statica** | **212** test Vitest (20 file) + **38** test Playwright E2E (17 file) |
| **Asset SVG pubblici** | **113** SVG (4.69 MB) |
| **Roadmap miglioramenti** | **23** interventi (P0: 4, P1: 7, P2: 8, P3: 4) |
<!-- AUTO:META:END -->

---

## 2. Organigramma Team Bot (9 Bot)

La gerarchia rispecchia l'organigramma di governo del progetto definito in [`teams/teams.json`](./teams/teams.json) e documentato in [`teams/README.md`](./teams/README.md): **MausBot 👑** coordina gli 8 specialisti verticali.

```mermaid
flowchart LR
    M["MausBot 👑<br/>Capo di gabinetto<br/>Claude Opus 5.5"]
    M --> S1["Scintilla<br/>Game Feel e Suono<br/>Claude Sonnet 5"]
    M --> S2["Officina<br/>Frontend (UX scacchiera)<br/>Claude Sonnet 5"]
    M --> S3["Scout<br/>Analista Prodotto e Ricerca<br/>Claude Opus 5.5"]
    M --> S4["Bugfix<br/>QA e Risoluzione Bug<br/>Claude Sonnet 5.5"]
    M --> S5["Regole<br/>Game Designer e Motore Regole<br/>Claude Sonnet 5.5"]
    M --> S6["Grafico<br/>Grafico e Illustratore SVG<br/>Claude Opus 5.5"]
    M --> S7["UI/UX Designer<br/>Designer UI/UX<br/>Claude Sonnet 5.5"]
    M --> S8["Cantiere<br/>Sviluppatore Full-Stack<br/>Claude Sonnet 5.5"]
```

<!-- AUTO:TEAM_TABLE:START -->
| Bot | Livello | Ruolo | Modello | Aree Principali | Commit (Lavoro/Merge) | Charter |
| --- | --- | --- | --- | --- | ---: | --- |
| **MausBot 👑** | Orchestratore | Capo di gabinetto | `Claude Opus 5.5` | `teams/**`, `PROJECT_SCHEMA.md`, `README.md` *(+1)* | **27** (2L / 25M) | [Charter](./teams/charters/mausbot.md) |
| **Scintilla** | Specialista | Sviluppatore Game Feel e Suono | `Claude Sonnet 5` | `src/client/sound.ts`, `src/client/audioControl.tsx`, `src/client/confetti.tsx` *(+5)* | **3** (3L / 0M) | [Charter](./teams/charters/scintilla.md) |
| **Officina** | Specialista | Sviluppatore Frontend (UX scacchiera e interazioni) | `Claude Sonnet 5` | `src/client/app.tsx`, `src/client/board.tsx`, `src/client/game.tsx` *(+14)* | **6** (6L / 0M) | [Charter](./teams/charters/officina.md) |
| **Scout** | Specialista | Analista Prodotto e Ricerca | `Claude Opus 5.5` | `teams/improvements.md`, `docs/**`, `src/shared/tutorial.ts` *(+4)* | **2** (2L / 0M) | [Charter](./teams/charters/scout.md) |
| **Bugfix** | Specialista | QA e Risoluzione Bug | `Claude Sonnet 5.5` | `tests/**`, `e2e/**`, `vitest.config.ts` *(+2)* | **15** (15L / 0M) | [Charter](./teams/charters/bugfix.md) |
| **Regole** | Specialista | Game Designer e Motore Regole | `Claude Sonnet 5.5` | `src/shared/rules.ts`, `src/shared/classic.ts`, `src/shared/discepoli.ts` *(+13)* | **10** (10L / 0M) | [Charter](./teams/charters/regole.md) |
| **Grafico** | Specialista | Grafico e Illustratore SVG | `Claude Opus 5.5` | `src/client/public/**`, `tools/gen-asset-svg.py`, `tools/gen-asset-round2.py` | **5** (5L / 0M) | [Charter](./teams/charters/grafico.md) |
| **UI/UX Designer** | Specialista | Designer UI/UX | `Claude Sonnet 5.5` | `src/client/style.css`, `src/client/visualThemes.ts`, `src/client/themePicker.tsx` *(+6)* | **5** (5L / 0M) | [Charter](./teams/charters/ui-ux-designer.md) |
| **Cantiere** | Specialista | Sviluppatore Full-Stack | `Claude Sonnet 5.5` | `src/server/**`, `src/shared/protocol.ts`, `src/client/net.ts` *(+9)* | **3** (3L / 0M) | [Charter](./teams/charters/cantiere.md) |
<!-- AUTO:TEAM_TABLE:END -->

---

## 3. Architettura di Sistema e Moduli

```mermaid
flowchart TB
    subgraph Client["Client Browser (Preact 11 + Vite 8 + Chessground)"]
        UI["Viste UI, Temi & Targeting<br/>(Officina, UI/UX Designer)"]
        GF["Audio Web Audio, Emote & VFX<br/>(Scintilla)"]
        SF["Bot Stockfish 19 WASM<br/>Web Worker (Regole, Cantiere)"]
        NET["Client HTTP / WebSocket<br/>(Cantiere)"]
    end

    subgraph Shared["Motore Condiviso (src/shared/)"]
        RULES["Regole, 18+ Abilità, 9 Personaggi, Caos<br/>(Regole)"]
        PROTO["Protocollo Client↔Server<br/>(Cantiere)"]
    end

    subgraph Server["Server Autoritativo Node 24 (src/server/)"]
        HTTP["HTTP API + Static Gzip<br/>(Cantiere)"]
        HUB["WebSocket Hub + Rate Limit<br/>(Cantiere)"]
        GAME["Macchina a Stati Partita<br/>(Cantiere, Regole)"]
        STORE["Store Memoria + Disco DATA_DIR<br/>(Cantiere)"]
    end

    UI --> NET
    GF --> UI
    SF --> NET
    UI --> RULES
    SF --> RULES
    NET <--> PROTO
    PROTO <--> HUB
    HTTP --> STORE
    HUB --> GAME
    GAME --> RULES
    GAME --> STORE
```

<!-- AUTO:MODULES:START -->
| Modulo / Directory | File | Righe (LOC) | Bot Responsabile |
| --- | ---: | ---: | --- |
| `src/client/` (root) | 35 | 10.969 | Officina / UI/UX / Scintilla |
| `src/client/bot/` | 6 | 811 | Regole / Cantiere |
| `src/server/` | 7 | 2.004 | Cantiere |
| `src/shared/` (root) | 18 | 1.905 | Regole / Cantiere |
| `src/shared/abilities/` | 20 | 1.466 | Regole |
| `src/shared/characters/` | 10 | 111 | Regole |
| `src/shared/bot/` | 1 | 252 | Regole |
| `tests/` | 21 | 3.364 | Bugfix |
| `e2e/` | 18 | 1.349 | Bugfix |
| `scripts/` & `tools/` | 5 | 2.233 | Cantiere / Grafico |
| **Totale** | **141** | **24.464** | Team completo |
<!-- AUTO:MODULES:END -->

---

## 4. Classificazione Commit per Bot

Ogni commit non-schema viene attribuito in modo deterministico su 4 livelli: (1) trailer esplicito `Bot: <Nome>` o tag `[Nome]`/`(Nome)`, (2) merge/inizializzazione → **MausBot 👑**, (3) pattern convenzionali italiani, (4) voto sui percorsi toccati (tetto 6 pt per bot). I commit `chore(schema):` sono esclusi per garantire idempotenza.

<!-- AUTO:COMMIT_STATS:START -->
| Bot | Totali | Lavoro | Merge | Quota | Distribuzione | File più toccati |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **MausBot 👑** | 27 | 2 | 25 | 35.5% | `██████████████████` | `README.md`, `.githooks/post-commit` |
| **Bugfix** | 15 | 15 | 0 | 19.7% | `██████████░░░░░░░░` | `src/client/style.css`, `e2e/discepoli.spec.ts` |
| **Regole** | 10 | 10 | 0 | 13.2% | `███████░░░░░░░░░░░` | `src/client/game.tsx`, `src/shared/discepoli.ts` |
| **Officina** | 6 | 6 | 0 | 7.9% | `████░░░░░░░░░░░░░░` | `src/client/game.tsx`, `src/client/style.css` |
| **Grafico** | 5 | 5 | 0 | 6.6% | `███░░░░░░░░░░░░░░░` | `src/client/public/pieces/discepoli/bB.svg`, `src/client/public/pieces/discepoli/bB2.svg` |
| **UI/UX Designer** | 5 | 5 | 0 | 6.6% | `███░░░░░░░░░░░░░░░` | `src/client/game.tsx`, `src/client/style.css` |
| **Cantiere** | 3 | 3 | 0 | 3.9% | `██░░░░░░░░░░░░░░░░` | `src/server/http.ts`, `src/server/hub.ts` |
| **Scintilla** | 3 | 3 | 0 | 3.9% | `██░░░░░░░░░░░░░░░░` | `src/client/emotes.tsx`, `src/client/style.css` |
| **Scout** | 2 | 2 | 0 | 2.6% | `█░░░░░░░░░░░░░░░░░` | `docs/ux/navigazione-storico.png`, `docs/ux/premove.png` |
<!-- AUTO:COMMIT_STATS:END -->

---

## 5. Milestone PR & Ultimi Commit

<!-- AUTO:MILESTONES:START -->
### Pull Request Integrate su `main`

| PR | Data | Commit | Branch | Descrizione |
| ---: | --- | --- | --- | --- |
| **#12** | 2026-11-30 | `baeb694` | `Fvnnico/railway/fix-deploy-251a11` | Railway Deployment #251a11 fix: Copy scripts dir in Docker build |
| **#11** | 2026-11-30 | `87fbb60` | `Fvnnico/feat/feel-social` | Game feel e social: suoni ed effetti abilità/matto, emote via WS con icone SVG, punteggio serie rivincite |
| **#10** | 2026-11-30 | `e102c18` | `Fvnnico/feat/modalita-caos` | Modalità Caos (7 modificatori) + euristica carte per il bot |
| **#9** | 2026-11-30 | `3f5ff27` | `Fvnnico/feat/ux-scacchiera` | Vassoio catture, premove e navigazione storico mosse |
| **#8** | 2026-11-30 | `0b1fe70` | `Fvnnico/feat/bot-stockfish` | Gioca contro il Bot (Stockfish 19 WASM, Classica e Discepoli) |
| **#7** | 2026-11-30 | `60f10bf` | `Fvnnico/feat/asset-emote` | Asset grafici: 8 emote, dorsi e icone carte, ritratti Codex, icona bot |
| **#6** | 2026-11-30 | `887f317` | `Fvnnico/feat/bersagli-codex` | Bersagli sulla scacchiera e Codex dei Discepoli |
| **#5** | 2026-11-30 | `70ea172` | `Fvnnico/revamp-grafica` | Revamp grafica: palette, home, abilità a carte e lobby |
| **#4** | 2026-11-29 | `445dc1f` | `Fvnnico/abilita-carte` | Abilità come carte: pescata su scacco, mano nascosta all'avversario |
| **#3** | 2026-11-29 | `88cc9cc` | `Fvnnico/bilanciamento-abilita` | Bilanciamento abilità: draft, stallo collaterale, Rivolta a 3, Manda la mappa, Ban evasion |
| **#2** | 2026-11-29 | `0884923` | `Fvnnico/pezzi-hd` | Pezzi Discepoli in alta qualità (rev4) + compressione |
| **#1** | 2026-11-29 | `48b7f5a` | `Fvnnico/modalita-discepoli` | Modalità classica + modalità Discepoli + anteprima mosse |

### Ultimi 15 Commit di Lavoro

| Commit | Data | Bot | Livello | Oggetto |
| --- | --- | --- | ---: | --- |
| `f626cda` | 2026-11-30 | **Officina** | T1 | feat(p3): controllo asset SVG in CI, eval bar e grafico Stockfish post-partita, backup profilo JSON |
| `245a634` | 2026-11-30 | **Officina** | T1 | feat(p2): caching ETag/304, payloadKind unico, audio Web Audio + cue, 9 sigilli Round 2 + /codex, PGN/ShareCard e README |
| `12bf208` | 2026-11-30 | **Cantiere** | T1 | fix(p1): zombie WS/pong timeout, leak voti, regole abilità, timeout Stockfish, animazioni e a11y scacchiera |
| `058050e` | 2026-11-30 | **Cantiere** | T1 | fix(server,assets): risolve tutti i P0 (persistenza asincrona, leak stanze, favicon/OG, hardening HTTP/WS) |
| `fd70899` | 2026-11-30 | **MausBot 👑** | T1 | chore(teams): configura team di 9 bot, schema auto-aggiornante e roadmap P0-P3 |
| `d04fa36` | 2026-11-30 | **Bugfix** | T4 | feat: tutorial interattivo /tutorial (10 lezioni verificate sul motore) con ingressi da Home, topbar e /abilita |
| `0b36c6e` | 2026-11-30 | **Scintilla** | T3 | feat: anima le bolle delle emote con entrata/idle/uscita diverse per tipo |
| `16e8aa6` | 2026-11-30 | **Officina** | T4 | feat: Enigma del Giorno/Tempesta mostrano le vere carte abilità, niente più riquadro |
| `10cbbd1` | 2026-11-30 | **Regole** | T3 | balance: nerf Ban evasion (niente cattura della Donna, niente scacco col doppio salto) + enigma, testi e test |
| `14bb2e9` | 2026-11-30 | **Bugfix** | T3 | fix: cursori a tema ovunque, niente più cursore di sistema Windows |
| `da9edb0` | 2026-11-30 | **Bugfix** | T3 | fix: topbar di /abilita allineata alle altre pagine (niente brand-king.svg inesistente) + e2e anti immagini rotte/404 |
| `a6c5370` | 2026-11-30 | **Officina** | T4 | feat: pagina dedicata /abilita con tutte le 18 abilità, difficoltà d'uso e filtri |
| `5de04d9` | 2026-11-30 | **Grafico** | T3 | style: aggiunti cursori SVG a tema Scacchi dei Discepoli (puntatore, clic, presa pezzi, mirino abilità) |
| `e48d6e0` | 2026-11-30 | **Bugfix** | T3 | fix: mostra anche le proprie reazioni emote e rimuove Carte Eco dalla Modalità Caos |
| `fef5cf8` | 2026-11-30 | **UI/UX Designer** | T3 | style(ux): polish UX/UI completo (tab Enigmi, card Home, bozza 18 compatta + 30s clamp, Profilo, mobile topbar) |
<!-- AUTO:MILESTONES:END -->

---

## 6. File Hotspots (Churn)

I file modificati più spesso segnalano i punti di maggiore coordinamento tra bot (in particolare `src/client/style.css` e `src/client/game.tsx`).

<!-- AUTO:HOTSPOTS:START -->
| File | Commit di Lavoro | Bot Proprietario |
| --- | ---: | --- |
| `src/client/style.css` | **28** | UI/UX Designer |
| `src/client/game.tsx` | **24** | Officina |
| `src/client/home.tsx` | **13** | UI/UX Designer |
| `src/server/http.ts` | **12** | Cantiere |
| `src/client/board.tsx` | **10** | Officina |
| `src/server/game.ts` | **10** | Cantiere |
| `src/server/hub.ts` | **10** | Cantiere |
| `src/shared/protocol.ts` | **10** | Cantiere |
| `e2e/discepoli.spec.ts` | **8** | Bugfix |
| `README.md` | **8** | MausBot 👑 |
| `src/shared/discepoli.ts` | **8** | Regole |
| `src/shared/variant.ts` | **8** | Regole |
| `src/client/app.tsx` | **7** | Officina |
| `src/client/texts.ts` | **7** | Scout |
| `tests/server.test.ts` | **7** | Bugfix |
<!-- AUTO:HOTSPOTS:END -->

---

## 7. Salute Tecnica, Test Coverage e Inventario Asset SVG

<!-- AUTO:TESTS:START -->
### Suite di Test

| Suite | File | Test (`it`/`test`) | Bot Responsabile |
| --- | ---: | ---: | --- |
| Vitest Unit & Integrazione (`tests/`) | 20 | **212** | Bugfix |
| Playwright E2E (`e2e/`) | 17 | **38** | Bugfix |

### Inventario Asset SVG (`src/client/public/`)

| Cartella | File SVG | Dimensione Totale |
| --- | ---: | ---: |
| `src/client/public/` | 1 | 826 B |
| `src/client/public/badges/` | 29 | 341.6 KB |
| `src/client/public/cards/` | 31 | 1.56 MB |
| `src/client/public/cursors/` | 8 | 9.4 KB |
| `src/client/public/emotes/` | 8 | 40.0 KB |
| `src/client/public/icons/` | 6 | 31.8 KB |
| `src/client/public/pieces/` | 30 | 2.71 MB |
| **Totale SVG** | **113** | **4.69 MB** |
<!-- AUTO:TESTS:END -->

---

## 8. Sintesi Roadmap Miglioramenti

Per il backlog completo con criteri di accettazione, file/righe esatte e matrice per bot, consulta [`teams/improvements.md`](./teams/improvements.md).

<!-- AUTO:IMPROVEMENTS:START -->
| Priorità | Interventi | Focus Principale |
| --- | ---: | --- |
| 🔴 **P0** (Critici) | **4** | Persistenza partite su disco, leak stanze, asset OG/favicon, hardening HTTP/WS |
| 🟠 **P1** (Alta) | **7** | Zombie WS, leak voti spettatori, regole `capturedOwn`/arrocco, timeout Stockfish, animazioni e a11y |
| 🟡 **P2** (Media) | **8** | Caching/SVGO asset, deduplicazione payload abilità, modularizzazione `game.tsx`/`style.css`, audio & PGN |
| 🟢 **P3** (Strategica) | **4** | Linter CI, eval bar post-partita, espansione enigmi/tutorial, export profilo JSON |
| **Totale** | **23** | Vedi dettaglio completo in [`teams/improvements.md`](./teams/improvements.md) |

### Azioni P0 Prioritarie

| ID | Intervento | Bot Responsabili |
| --- | --- | --- |
| **P0-1** | ✅ Persistere le mutazioni di partita su disco e rendere `Store.write()` non-bloccante | **Cantiere**, **Bugfix** |
| **P0-2** | ✅ Risolvere il leak di partite fantasma con nome creatore non valido in `POST /api/partite` | **Bugfix**, **Cantiere** |
| **P0-3** | ✅ Creare gli asset root mancanti `/favicon.svg`, `/og.png`, `/og-icon.png` | **Grafico**, **UI/UX Designer** |
| **P0-4** | ✅ Proteggere il parsing URL su WebSocket `upgrade` e aggiungere header di sicurezza HTTP | **Cantiere**, **Bugfix** |
<!-- AUTO:IMPROVEMENTS:END -->
