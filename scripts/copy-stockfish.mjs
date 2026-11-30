// Copia il motore Stockfish (WASM lite, single-thread) dal pacchetto npm `stockfish`
// in src/client/public/stockfish, da dove Vite lo serve e lo include nella build.
// Licenza del motore: GPL-3.0 (come questo progetto).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'stockfish');
const to = join(root, 'src', 'client', 'public', 'stockfish');
const files = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

if (!existsSync(join(from, 'bin', files[0]))) {
  console.error('Pacchetto "stockfish" non trovato: esegui npm install.');
  process.exit(1);
}
mkdirSync(to, { recursive: true });
for (const file of files) copyFileSync(join(from, 'bin', file), join(to, file));
copyFileSync(join(from, 'Copying.txt'), join(to, 'COPYING.txt'));
console.log(`Stockfish copiato in ${to}`);
