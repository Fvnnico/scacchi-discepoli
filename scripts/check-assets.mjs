#!/usr/bin/env node
/**
 * Controllo statico degli asset SVG in src/client/public/:
 * - verifica che ogni .svg sia marcato <svg e privo di tag <script>
 * - segnala i file oltre la soglia di avviso (default 100 KB)
 * - fallisce se un SVG supera la soglia massima (default 250 KB)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const PUBLIC_DIR = join(ROOT, 'src', 'client', 'public');
const WARN_BYTES = 100 * 1024;
const MAX_BYTES = Number(process.env.MAX_SVG_KB ?? 250) * 1024;

const walk = (dir) => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile() && entry.name.endsWith('.svg')) out.push(full);
  }
  return out;
};

const files = walk(PUBLIC_DIR);
let totalBytes = 0;
const warnings = [];
const errors = [];

for (const file of files) {
  const rel = relative(ROOT, file);
  const size = statSync(file).size;
  totalBytes += size;
  const content = readFileSync(file, 'utf8');
  if (!content.includes('<svg')) errors.push(`${rel}: manca il tag <svg>`);
  if (/<script\b/i.test(content)) errors.push(`${rel}: contiene un tag <script> non ammesso`);
  if (size > MAX_BYTES) {
    errors.push(`${rel}: ${(size / 1024).toFixed(1)} KB supera il limite massimo di ${(MAX_BYTES / 1024).toFixed(0)} KB`);
  } else if (size > WARN_BYTES) {
    warnings.push(`${rel}: ${(size / 1024).toFixed(1)} KB (> 100 KB)`);
  }
}

console.log(`Asset SVG verificati: ${files.length} file, totale ${(totalBytes / 1024).toFixed(1)} KB.`);
if (warnings.length > 0) {
  console.log(`Avvisi peso (> 100 KB): ${warnings.length} file`);
}
if (errors.length > 0) {
  console.error('Errori asset SVG:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
