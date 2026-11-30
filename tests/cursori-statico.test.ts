import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CLIENT_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../src/client');

function collectFiles(dir: string, exts: string[], out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'public') continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) collectFiles(full, exts, out);
    else if (exts.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}

const isThemed = (value: string) => value.includes('var(--cursor-') || value.includes('url(/cursors/');

describe('cursori a tema: nessun cursor: grezzo (deve usare var(--cursor-*) con fallback)', () => {
  it('ogni dichiarazione cursor: nei CSS di src/client usa una variabile a tema', () => {
    const files = collectFiles(CLIENT_DIR, ['.css']);
    expect(files.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of files) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const match = line.match(/cursor\s*:\s*([^;]+);/);
        if (match && !isThemed(match[1]!)) {
          offenders.push(`${path.relative(CLIENT_DIR, file)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });

  it('nessuno style inline con cursor: grezzo in src/client (.ts/.tsx)', () => {
    const files = collectFiles(CLIENT_DIR, ['.ts', '.tsx']);
    const offenders: string[] = [];
    for (const file of files) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (!/cursor\s*:/.test(line) || isThemed(line)) return;
        offenders.push(`${path.relative(CLIENT_DIR, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders, offenders.join('\n')).toEqual([]);
  });
});
