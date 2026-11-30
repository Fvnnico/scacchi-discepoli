# Scacchi dei Discepoli

Scacchi online tra amici: uno crea la partita, manda il link, l'altro apre, scrive il nome e si gioca. Nessun account.

Sito Node 24 con un server WebSocket autoritativo (le mosse le valida sempre il server) e un client Preact con
[chessground](https://github.com/lichess-org/chessground) per la scacchiera e [chessops](https://github.com/lichess-org/chessops)
per le regole. Sono disponibili due modalità:

- **Classica**: scacchi normali.
- **Discepoli**: 9 personaggi (Impero vs CGI) e **18 abilità** giocabili come carte al posto di una mossa.
  - **Bozza 1-2-2-1** (30s per scelta): in modalità **Classica** si sceglie tra tutte le 18 abilità; nella variante **Il Pozzo** ogni turno propone 3 carte casuali e le 2 scartate restano visibili.
  - **Pescata su scacco**: ogni scacco fa pescare una carta casuale (fino a 5 a testa), con mano nascosta all'avversario, **angoli ZEN** (`a1`/`h8`) protetti e divieto di stallo collaterale.
  - **Modalità Caos** (opzionale): un modificatore globale casuale per partita tra 7 disponibili.
- **Modalità singolo e apprendimento**:
  - **Enigma del Giorno** (`/enigma`) e **Tempesta di Abilità** (`/tempesta`, 3 minuti) basati sul motore regole reale.
  - **Tutorial interattivo** (`/tutorial`, 10 lezioni guidate), **Grimorio abilità** (`/abilita`), **Codex** (`/codex`) e **Profilo locale** (`/profilo`) con 29 traguardi sbloccabili.

## Sviluppo in locale

Richiede Node 24 (il progetto dichiara `"engines": { "node": ">=24" }` in `package.json`).

```bash
npm install
npm run dev:server   # server su http://127.0.0.1:3000, con --watch
npm run dev:client   # client Vite su http://127.0.0.1:5173, proxato verso il server
```

Script utili:

```bash
npm run typecheck   # tsc --noEmit
npm test            # test unitari (vitest)
npm run build       # build client (vite) + server (esbuild) in dist/
npm start           # avvia la build di produzione (dist/server/main.js)
npm run e2e         # end-to-end Playwright, sulla build di produzione
```

**Attenzione:** i test e2e lanciano `node dist/server/main.js`, cioè la build di produzione, non il server di
sviluppo con reload automatico. Dopo ogni modifica a client o server bisogna rilanciare `npm run build` prima di
`npm run e2e`, altrimenti i test girano contro codice vecchio.

### Modalità Discepoli — grafica dei pezzi

Le SVG dei pezzi Discepoli sono in `src/client/public/pieces/discepoli/`. Tre coppie di personaggi condividono lo
stesso ruolo scacchistico ma hanno disegni diversi: Deso/Jodus (torre), Crista/Living (alfiere), Vnder/Looping
(cavallo). Convenzione dei nomi file (dedotta dalla casa di partenza del pezzo, non dal personaggio che gli viene
assegnato in partita): i file con nome standard (`wR.svg`, `bB.svg`, `bN.svg`, ...) disegnano Deso/Crista/Vnder,
usati dai pezzi che partono dalle case di donna (a/b/c); i file con suffisso `2` (`wR2.svg`, ...) disegnano
Jodus/Living/Looping, usati dai pezzi che partono dalle case di re (f/g/h). L'identità segue il pezzo per tutta la
partita (es. una torre che si sposta resta la "sua" torre), non la casa in cui si trova in un dato momento.

I disegni di Jodus/Vnder/Living sono provvisori. Per sostituirli basta copiare i nuovi file SVG sugli stessi nomi in
quella cartella: nessuna modifica al codice è necessaria.

## Giocare contro il Bot (Stockfish)

Dalla Home, "Gioca contro il Bot": scegli colore, livello (6 livelli, da Apprendista a Gran Maestro), modalità (Classica o Discepoli) e tempo.

- Il motore è [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 (WASM lite, single-thread, GPL-3.0), eseguito in un Web Worker nel browser: nessun carico sul server. `npm run build` / `npm run dev:client` lo copiano da `node_modules/stockfish` in `src/client/public/stockfish/` (`scripts/copy-stockfish.mjs`).
- Il bot è un secondo giocatore: il tuo browser apre una seconda connessione alla stessa stanza (privata) e gioca per lui. Il server resta l'unica autorità e valida mosse, carte, bozza e orologi del bot come per chiunque.
- Discepoli: il bot sceglie da solo le carte in bozza; a ogni turno prova ogni carta in mano con il motore regole e chiede a Stockfish una valutazione breve della posizione risultante: gioca la carta solo se supera la mossa migliore di una soglia che dipende dal livello.
- La rivincita funziona come tra amici (il bot accetta e i colori si invertono). Codice in `src/client/bot/`, test in `tests/bot.test.ts` ed `e2e/bot.spec.ts`.

## Deploy su Railway

Un solo servizio Node, che serve il sito e il WebSocket sulla stessa porta. Lo gestisce il proprietario del progetto
sul proprio account Railway; questi sono i passi.

**Ramo di deploy: `main`.** Railway deploya sempre da `main`: gli altri branch (es. `revamp-grafica`) vanno uniti lì
con una PR prima di finire in produzione.

1. **New Project → Deploy from GitHub repo** → `fvnnico/scacchi-discepoli`, branch `main`.
   Railway trova il `Dockerfile` alla radice del repo e lo usa da solo: non servono `railway.json` né `railway.toml`,
   sono deprecati.
2. **Settings → Networking → Generate Domain** (oppure collega un dominio proprio). `wss://` funziona dietro il proxy
   di Railway senza configurazioni aggiuntive.
3. **Settings → Deploy → Healthcheck Path:** `/health`. È il solo campo da impostare a mano.
4. **Volume:** clic destro sul servizio → **Attach Volume**, mount path `/data`. Facoltativo: senza volume il server
   funziona comunque, ma perde le partite salvate a ogni riavvio.
5. **Variables:**
   - `DATA_DIR=/data` — dove salvare le partite su disco (opzionale: se assente, lo stato resta solo in memoria).
   - `NODE_ENV=production`
   - `PORT` non va impostata a mano: la fornisce Railway e il server la legge da `process.env.PORT`.
6. **Repliche:** lasciarne **1**. Lo stato delle partite in corso vive in memoria sul singolo processo, quindi niente
   scaling orizzontale.
7. **Deploy automatici:** ogni merge su `main` rideploya il servizio. Per un ambiente di prova separato:
   **Environments → New → staging**, collegato a un branch `staging`.

Un database non serve per questa fase: le partite si salvano come file nel volume e quelle vecchie si cancellano da
sole dopo qualche giorno.

## Licenza e crediti

Il progetto è distribuito sotto licenza **GPL-3.0-or-later** (vedi [LICENSE](./LICENSE)), perché usa due librerie
GPL-3.0 di [lichess.org](https://lichess.org):

- [**chessground**](https://github.com/lichess-org/chessground) — la scacchiera: trascinamento, evidenziazioni,
  promozione.
- [**chessops**](https://github.com/lichess-org/chessops) — regole degli scacchi e validazione delle mosse.

I pezzi placeholder del tema "Classico" sono il set **cburnett** di Colin M.L. Burnett (CC BY-SA 3.0, distribuito con
lichess), usati in attesa delle caricature originali della Fase 2.

Grazie al team di lichess.org per aver reso pubblico questo lavoro.

## Modalità Caos

Opzione facoltativa alla creazione di una partita Discepoli: viene estratto **un modificatore globale casuale**, annunciato in un badge in partita. Tutti i modificatori agiscono solo su carte/bozza (mai sulla scacchiera, quindi nessuno stallo collaterale) e la pescata resta limitata a 5 per giocatore.

| Modificatore | Effetto |
| --- | --- |
| Scacco = 2 carte | ogni scacco pesca 2 carte (entro il tetto di 5) |
| Mano iniziale +1 | quarta carta casuale dopo la bozza, non conta come pescata |
| Doppioni consentiti | nella bozza si può copiare l'avversario (non se stessi) |
| Ronin gratis | un Ronin in più in mano per ciascuno |
| Santuario ZEN | muovere su a1/h8 pesca una carta |
| Primo sangue | la prima cattura di ciascuno pesca una carta |
| Pioggia di carte | alla 10ª, 20ª... mossa propria si pesca una carta |

Il modificatore e le carte extra sono salvati nello snapshot (`chaos`, `bonusCards`, `drawsMore`): `restore()` li riapplica senza rng.

## Team di Bot, Schema di Progetto e Roadmap

Il progetto è organizzato attorno a un team di **9 bot** coordinati da **MausBot 👑** (*Capo di gabinetto*):

- [**Schema di progetto auto-aggiornato (`PROJECT_SCHEMA.md`)**](./PROJECT_SCHEMA.md) — riepilogo vivo di organigramma, architettura, moduli, commit classificati per bot, hotspot, copertura test e asset SVG.
- [**Guida al Team e Charter (`teams/README.md`)**](./teams/README.md) — ruoli, modelli, matrice di routing, convenzione `Bot: <Nome>` e charter individuali in `teams/charters/`.
- [**Roadmap dei miglioramenti (`teams/improvements.md`)**](./teams/improvements.md) — backlog prioritizzato (P0–P3) con interventi assegnati ai singoli bot.

Per mantenere aggiornato `PROJECT_SCHEMA.md` in locale a ogni commit:

```bash
npm run hooks:install   # attiva .githooks/post-commit
npm run schema:update   # rigenera manualmente PROJECT_SCHEMA.md
npm run schema:check    # verifica che PROJECT_SCHEMA.md sia allineato (CI/locale)
```

