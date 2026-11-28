# Scacchi dei Discepoli

Scacchi online tra amici: uno crea la partita, manda il link, l'altro apre, scrive il nome e si gioca. Nessun account.

Sito Node 24 con un server WebSocket autoritativo (le mosse le valida sempre il server) e un client Preact con
[chessground](https://github.com/lichess-org/chessground) per la scacchiera e [chessops](https://github.com/lichess-org/chessops)
per le regole. Al momento è disponibile la modalità **Classica**; la modalità **Discepoli** (carte potere e abilità) arriva
nelle fasi successive.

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

## Deploy su Railway

Un solo servizio Node, che serve il sito e il WebSocket sulla stessa porta. Lo gestisce il proprietario del progetto
sul proprio account Railway; questi sono i passi.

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
