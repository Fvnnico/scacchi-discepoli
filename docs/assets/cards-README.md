# Carte, ritratti, emote e icone — Scacchi dei Discepoli

Stile C (cute-dark disegnato a mano), versione HD **senza** `<filter>`, `fe*` o `<image>`.
Tremolio "a mano" cotto nella geometria (seme fisso), contorno spesso con sagoma duplicata.
Palette: **Impero** (Bianco) legno e ottone; **CGI** (Nero) acciaio, rosso e nero.
Generati da `tools/gen-asset-svg.py` (poi `svgo --multipass`, tranne i ritratti); il server li comprime in gzip al volo.

## Dorsi carte — `cards/` (viewBox 200x280, proporzione 5:7)

| File | Uso |
| --- | --- |
| `dorso-impero.svg` | Carta coperta del Bianco (legno, cornice ottone, ottagono stile Castel del Monte con corona) |
| `dorso-cgi.svg` | Carta coperta del Nero (acciaio, bordo rosso smussato, ingranaggio, targa "CGI") |

## Icone abilità — `cards/abilita/` (viewBox 128x128, nome = `AbilityId`)

| File | Abilità | Personaggio |
| --- | --- | --- |
| `purga-purga.svg` | Purga Purga | Fresh (Re) |
| `fuori-dai-piedi.svg` | Fuori dai piedi! | Pippo (Donna) |
| `manda-la-mappa.svg` | Manda la mappa | Deso (Torre a/c) |
| `al-patibolo.svg` | Al patibolo | Jodus (Torre f/h) |
| `comunicato-in-maiuscolo.svg` | Comunicato in maiuscolo | Crista (Alfiere c) |
| `governo-fantoccio.svg` | Governo fantoccio | Living (Alfiere f) |
| `ban-evasion.svg` | Ban evasion | Vnder (Cavallo b) |
| `ronin.svg` | Ronin | Looping (Cavallo g) |
| `rivolta.svg` | Rivolta | Discepolo / Inserviente (Pedone) |

Uso: `/cards/abilita/${abilityId}.svg`.

## Ritratti Codex — `cards/ritratti/` (viewBox 240x320, 3:4)

`fresh.svg`, `pippo.svg`, `deso.svg`, `jodus.svg`, `crista.svg`, `living.svg`, `vnder.svg`, `looping.svg`, `discepolo.svg`.
Cornice in legno e ottone, arco barocco (Chiesa Madre di Palma di Montechiaro), pavimento a scacchiera
`#ece0c8`/`#4a3423`; il personaggio è il pezzo HD rev4 lato Impero (`pieces/discepoli/w*.svg`) incorporato come vettore.
Nessun testo nel disegno: il nome lo mette la UI.

## Emote — `emotes/` (viewBox 128x128, leggibili a 48 px)

`scacco.svg`, `furbata.svg`, `gg.svg`, `purga.svg`, `ops.svg`, `pensa.svg`, `ridere.svg`, `rabbia.svg`.

## Icone UI — `icons/` (viewBox 128x128)

`bot.svg` — testa di robot CGI per il bottone "Gioca contro il Bot".
