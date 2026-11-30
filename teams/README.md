# Team di Bot — Scacchi dei Discepoli

Questa directory definisce la struttura operativa del team di **9 bot specializzati** che gestisce lo sviluppo, il design, la qualità e la manutenzione di **Scacchi dei Discepoli**.

- **Registro machine-readable (fonte unica di verità):** [`teams/teams.json`](./teams.json)
- **Schema di progetto auto-aggiornato:** [`PROJECT_SCHEMA.md`](../PROJECT_SCHEMA.md)
- **Roadmap dei miglioramenti prioritizzati (P0–P3):** [`teams/improvements.md`](./improvements.md)

---

## Organigramma

```mermaid
flowchart LR
    M["MausBot 👑<br/>Capo di gabinetto<br/>Claude Opus 5.5"]
    M --> S1["Scintilla<br/>Sviluppatore Game Feel e Suono<br/>Claude Sonnet 5"]
    M --> S2["Officina<br/>Sviluppatore Frontend (UX scacchiera)<br/>Claude Sonnet 5"]
    M --> S3["Scout<br/>Analista Prodotto e Ricerca<br/>Claude Opus 5.5"]
    M --> S4["Bugfix<br/>QA e Risoluzione Bug<br/>Claude Sonnet 5.5"]
    M --> S5["Regole<br/>Game Designer e Motore Regole<br/>Claude Sonnet 5.5"]
    M --> S6["Grafico<br/>Grafico e Illustratore SVG<br/>Claude Opus 5.5"]
    M --> S7["UI/UX Designer<br/>Designer UI/UX<br/>Claude Sonnet 5.5"]
    M --> S8["Cantiere<br/>Sviluppatore Full-Stack<br/>Claude Sonnet 5.5"]
```

---

## Ruoli e Charter Operativi

> **Nota sui modelli:** i modelli indicati nella tabella provengono dall'organigramma di riferimento e sono puramente indicativi — non c'è alcun vincolo a usare quei modelli specifici: i ruoli servono solo a organizzare chiaramente responsabilità e aree del progetto.

| Bot | Livello | Ruolo | Modello (indicativo) | Charter |
| --- | --- | --- | --- | --- |
| **MausBot 👑** | Orchestratore | Capo di gabinetto | `Claude Opus 5.5` | [`charters/mausbot.md`](./charters/mausbot.md) |
| **Scintilla** | Specialista | Sviluppatore Game Feel e Suono | `Claude Sonnet 5` | [`charters/scintilla.md`](./charters/scintilla.md) |
| **Officina** | Specialista | Sviluppatore Frontend (UX scacchiera e interazioni) | `Claude Sonnet 5` | [`charters/officina.md`](./charters/officina.md) |
| **Scout** | Specialista | Analista Prodotto e Ricerca | `Claude Opus 5.5` | [`charters/scout.md`](./charters/scout.md) |
| **Bugfix** | Specialista | QA e Risoluzione Bug | `Claude Sonnet 5.5` | [`charters/bugfix.md`](./charters/bugfix.md) |
| **Regole** | Specialista | Game Designer e Motore Regole | `Claude Sonnet 5.5` | [`charters/regole.md`](./charters/regole.md) |
| **Grafico** | Specialista | Grafico e Illustratore SVG | `Claude Opus 5.5` | [`charters/grafico.md`](./charters/grafico.md) |
| **UI/UX Designer** | Specialista | Designer UI/UX | `Claude Sonnet 5.5` | [`charters/ui-ux-designer.md`](./charters/ui-ux-designer.md) |
| **Cantiere** | Specialista | Sviluppatore Full-Stack | `Claude Sonnet 5.5` | [`charters/cantiere.md`](./charters/cantiere.md) |

---

## Matrice di Routing (Chi fa cosa)

| Richiesta / Tipo di intervento | Bot Primario | Bot di Supporto / Handoff |
| --- | --- | --- |
| Pianificazione sprint, merge PR, governance, release | **MausBot 👑** | Tutti gli specialisti |
| Nuove abilità, bilanciamento, Caos, bozza, PGN, euristica bot | **Regole** | **Officina**, **Cantiere**, **Bugfix** |
| Interazione scacchiera, targeting, premove, viste Preact | **Officina** | **UI/UX Designer**, **Scintilla**, **Bugfix** |
| CSS, 8 temi visivi, layout responsive, Home, accessibilità | **UI/UX Designer** | **Officina**, **Grafico**, **Scout** |
| Pezzi Discepoli SVG, carte, ritratti, badge, cursori, OG/favicon | **Grafico** | **UI/UX Designer**, **Officina** |
| Audio Web Audio, SFX/VFX, coriandoli, emote animate, callout | **Scintilla** | **Officina**, **UI/UX Designer** |
| Server HTTP/WS, persistenza disco, rate limit, Docker, CI/CD, script | **Cantiere** | **Bugfix**, **Officina** |
| Bugfix, race condition, memory leak, test Vitest/Playwright, QA | **Bugfix** | Owner dell'area colpita |
| Analisi prodotto, backlog miglioramenti, testi, tutorial, achievement | **Scout** | **MausBot 👑**, **Regole**, **UI/UX Designer** |

---

## Convenzione Commit per Attribuzione Automatica

Lo script [`scripts/update-project-schema.mjs`](../scripts/update-project-schema.mjs) analizza la cronologia `git` e assegna ogni commit al bot responsabile in 4 livelli deterministici:

1. **Livello 1 — Attribuzione esplicita (consigliata per tutti i nuovi commit):**
   - Trailer nel corpo del commit: `Bot: <Nome>` (e opzionalmente `Co-Bot: <Nome>`)
   - Oppure tag nel titolo: `feat(scacchiera): animazioni fluide [Scintilla]` oppure `fix(server): leak voti (Bugfix)`
2. **Livello 2 — Merge & Coordinamento:** merge commit / `Merge pull request #N` / `Initial commit` → **MausBot 👑**.
3. **Livello 3 — Pattern semantici ad alto segnale:** `fix:`/`QA` → **Bugfix**, `balance:`/`Caos` → **Regole**, `feat(assets):` → **Grafico**, `style(ux):`/temi → **UI/UX Designer**, audio/emote → **Scintilla**, docs/README → **Scout**.
4. **Livello 4 — Voto per file modificati (capped bucket):** ogni file modificato vota il bot proprietario secondo `teams/teams.json` (tetto massimo 6 punti per bot per evitare che commit massivi di asset oscurino modifiche full-stack).

Esempio di commit conforme:
```text
fix(store): persiste le mosse su disco in modo asincrono

Bot: Cantiere
Co-Bot: Bugfix
```

*(I commit automatici con prefisso `chore(schema):` vengono esclusi dai conteggi e dallo snapshot `HEAD` per garantire idempotenza al 100%.)*

---

## Protocollo di Escalation & Handoff

1. **Ingresso task:** **MausBot 👑** riceve la richiesta, verifica l'impatto su `PROJECT_SCHEMA.md` e `teams/improvements.md`, e assegna il task a un bot primario (più eventuali co-owner).
2. **Esecuzione specialistica:** il bot lavora esclusivamente nei propri `ownedPaths` (o coordina un handoff esplicito se servono modifiche fuori perimetro).
3. **Verifica QA:** ogni modifica a logica di gioco, server o UI passa da **Bugfix** (`npm run typecheck`, `npm test`, `npm run build`, e per modifiche runtime `npm run e2e`).
4. **Chiusura & Aggiornamento Schema:** prima del merge su `main`, `PROJECT_SCHEMA.md` viene aggiornato automaticamente tramite hook locale o GitHub Actions.

---

## Attivazione Auto-Aggiornamento Locale (Git Hook)

Per mantenere [`PROJECT_SCHEMA.md`](../PROJECT_SCHEMA.md) sempre sincronizzato ad ogni commit locale:

```bash
npm run hooks:install
```

Il comando imposta `core.hooksPath` su `.githooks` (dove risiede `.githooks/post-commit`). Comandi manuali disponibili:

```bash
npm run schema:update   # rigenera PROJECT_SCHEMA.md
npm run schema:check    # verifica in CI/locale che PROJECT_SCHEMA.md sia allineato (exit 0/1)
```

Per saltare temporaneamente l'hook su un singolo commit: `SKIP_SCHEMA_HOOK=1 git commit ...`.
In parallelo, il workflow `.github/workflows/update-schema.yml` mantiene automaticamente aggiornato `PROJECT_SCHEMA.md` a ogni push su `main`.
