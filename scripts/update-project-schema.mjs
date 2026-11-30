#!/usr/bin/env node
// Generatore deterministico e idempotente di PROJECT_SCHEMA.md per Scacchi dei Discepoli.
// Zero dipendenze esterne (solo moduli built-in Node ESM, compatibile con Node 22 e Node 24).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

const MAX_BUCKET_POINTS = 6;
const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.css', '.py']);

/**
 * Carica e valida il registro dei bot da teams/teams.json.
 * @param {string} [rootDir]
 */
export function loadTeamsConfig(rootDir = DEFAULT_ROOT_DIR) {
  const teamsPath = path.join(rootDir, 'teams', 'teams.json');
  const raw = readFileSync(teamsPath, 'utf8');
  const config = JSON.parse(raw);
  const allBots = [config.orchestrator, ...(config.specialists ?? [])].filter(Boolean);
  return { ...config, allBots };
}

/**
 * Verifica se un commit appartiene agli aggiornamenti automatici dello schema
 * (esclusi da statistiche, conteggi e ancora HEAD per garantire idempotenza).
 * @param {{ subject?: string }} commit
 * @param {{ commitConvention?: { excludedPrefixes?: string[] } }} [teamsConfig]
 */
export function isExcludedSchemaCommit(commit, teamsConfig) {
  const subject = (commit?.subject ?? '').trim();
  const prefixes = teamsConfig?.commitConvention?.excludedPrefixes ?? ['chore(schema):'];
  return prefixes.some((prefix) => subject.toLowerCase().startsWith(prefix.toLowerCase()));
}

/**
 * Normalizza un nome bot per il matching case-insensitive senza emoji.
 * @param {string} value
 */
function normalizeBotToken(value) {
  return value
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .trim()
    .toLowerCase();
}

/**
 * Risolve una stringa (id, nome o displayName) in un bot del registro.
 * @param {string} rawToken
 * @param {ReturnType<typeof loadTeamsConfig>} teamsConfig
 */
function findBotByToken(rawToken, teamsConfig) {
  const token = normalizeBotToken(rawToken);
  if (!token) return null;
  for (const bot of teamsConfig.allBots) {
    if (
      normalizeBotToken(bot.id) === token ||
      normalizeBotToken(bot.name) === token ||
      normalizeBotToken(bot.displayName) === token
    ) {
      return bot;
    }
  }
  return null;
}

/**
 * Controlla se un percorso relativo del repo corrisponde a un pattern in ownedPaths.
 * Restituisce un punteggio di specificità (0 = nessun match, maggiore = più specifico).
 * @param {string} filePath
 * @param {string} pattern
 */
export function matchOwnedPath(filePath, pattern) {
  const normalizedFile = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  const normalizedPattern = pattern.replace(/\\/g, '/').replace(/^\.\//, '');

  if (normalizedFile === normalizedPattern) {
    return 1000 + normalizedPattern.length;
  }
  if (normalizedPattern.endsWith('/**')) {
    const prefix = normalizedPattern.slice(0, -3);
    if (normalizedFile === prefix || normalizedFile.startsWith(`${prefix}/`)) {
      return 100 + prefix.length;
    }
  }
  if (normalizedPattern.endsWith('/*')) {
    const prefix = normalizedPattern.slice(0, -2);
    if (normalizedFile.startsWith(`${prefix}/`) && !normalizedFile.slice(prefix.length + 1).includes('/')) {
      return 200 + prefix.length;
    }
  }
  return 0;
}

/**
 * Determina il bot proprietario e il pattern ownedPaths vincente per un file.
 * @param {string} filePath
 * @param {ReturnType<typeof loadTeamsConfig>} teamsConfig
 */
function resolveFileOwnerMatch(filePath, teamsConfig) {
  let bestBot = null;
  let bestPattern = null;
  let bestScore = 0;

  for (const bot of teamsConfig.allBots) {
    for (const pattern of bot.ownedPaths ?? []) {
      const score = matchOwnedPath(filePath, pattern);
      if (
        score > bestScore ||
        (score > 0 &&
          score === bestScore &&
          bestBot &&
          (bot.id < bestBot.id || (bot.id === bestBot.id && pattern < bestPattern)))
      ) {
        bestScore = score;
        bestBot = bot;
        bestPattern = pattern;
      }
    }
  }
  return bestBot ? { bot: bestBot, pattern: bestPattern } : null;
}

/**
 * Determina il bot proprietario di un file in base a ownedPaths di teams.json.
 * @param {string} filePath
 * @param {ReturnType<typeof loadTeamsConfig>} teamsConfig
 */
export function resolveFileOwner(filePath, teamsConfig) {
  return resolveFileOwnerMatch(filePath, teamsConfig)?.bot ?? null;
}

/**
 * Classificatore deterministico a 4 livelli per attribuire ogni commit a un bot.
 * @param {{
 *   hash?: string,
 *   shortHash?: string,
 *   date?: string,
 *   author?: string,
 *   parents?: string[],
 *   subject: string,
 *   body?: string,
 *   files?: string[],
 * }} commit
 * @param {ReturnType<typeof loadTeamsConfig>} teamsConfig
 */
export function classifyCommit(commit, teamsConfig) {
  const subject = (commit.subject ?? '').trim();
  const body = commit.body ?? '';
  const parents = commit.parents ?? [];
  const files = commit.files ?? [];
  const orchestrator = teamsConfig.orchestrator;

  // Livello 1: Attribuzione esplicita via trailer `Bot: <Nome>` nel corpo o `[Nome]` / `(Nome)` nel titolo.
  const trailerMatches = body.matchAll(/^\s*Bot\s*:\s*(.+)$/gim);
  for (const match of trailerMatches) {
    const bot = findBotByToken(match[1], teamsConfig);
    if (bot) {
      return { botId: bot.id, botName: bot.displayName, tier: 1, reason: `trailer Bot: ${bot.name}` };
    }
  }

  const bracketMatches = subject.matchAll(/\[([^\]]+)\]|\(([^)]+)\)/g);
  for (const match of bracketMatches) {
    const candidate = match[1] ?? match[2];
    const bot = findBotByToken(candidate, teamsConfig);
    if (bot) {
      return { botId: bot.id, botName: bot.displayName, tier: 1, reason: `tag esplicito (${bot.name})` };
    }
  }

  // Livello 2: Merge commit e commit di inizializzazione / coordinamento -> MausBot.
  if (parents.length > 1 || /^Merge\b/i.test(subject) || /^Initial commit\b/i.test(subject)) {
    return {
      botId: orchestrator.id,
      botName: orchestrator.displayName,
      tier: 2,
      reason: 'merge o inizializzazione repository',
    };
  }

  // Livello 3: Pattern convenzionali / semantici italiani ad alto segnale.
  const byId = (id) => teamsConfig.allBots.find((b) => b.id === id) ?? orchestrator;

  if (
    /^feat\(assets\):/i.test(subject) ||
    /cursori?\s*svg/i.test(subject) ||
    /pezzi discepoli in alta qualit/i.test(subject) ||
    /asset svg/i.test(subject)
  ) {
    const bot = byId('grafico');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern asset/SVG' };
  }

  if (
    /^fix(\([^)]+\))?:/i.test(subject) ||
    /\bQA\b/.test(subject) ||
    /race condition/i.test(subject) ||
    /\bcorregge\b/i.test(subject) ||
    /\brisolve\b/i.test(subject)
  ) {
    const bot = byId('bugfix');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern fix/QA' };
  }

  if (
    /^balance(\([^)]+\))?:/i.test(subject) ||
    /bilanciamento/i.test(subject) ||
    /modalit[àa]\s+caos/i.test(subject) ||
    /motore delle abilit[àa]/i.test(subject) ||
    /euristica-carte/i.test(subject)
  ) {
    const bot = byId('regole');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern regole/bilanciamento' };
  }

  if (
    /anima le bolle/i.test(subject) ||
    /suoni ed effetti/i.test(subject) ||
    /game feel/i.test(subject) ||
    /icone svg emote/i.test(subject) ||
    /\bfoley\b/i.test(subject)
  ) {
    const bot = byId('scintilla');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern game feel/suono' };
  }

  if (
    /^style(\(ux\))?:/i.test(subject) ||
    /revamp grafico/i.test(subject) ||
    /temi visivi/i.test(subject) ||
    /\bventaglio\b/i.test(subject) ||
    /home dedicata/i.test(subject)
  ) {
    const bot = byId('ui-ux-designer');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern UI/UX e temi' };
  }

  if (
    /^docs(\([^)]+\))?:/i.test(subject) ||
    (files.length > 0 &&
      files.every((f) => f === 'README.md' || f.startsWith('docs/') || f === 'teams/improvements.md'))
  ) {
    const bot = byId('scout');
    return { botId: bot.id, botName: bot.displayName, tier: 3, reason: 'pattern documentazione/prodotto' };
  }

  // Livello 4: Voto per bucket (botId, pattern) con tetto massimo (MAX_BUCKET_POINTS per bucket).
  const botBuckets = new Map();
  for (const filePath of files) {
    const match = resolveFileOwnerMatch(filePath, teamsConfig);
    if (!match) continue;
    let patterns = botBuckets.get(match.bot.id);
    if (!patterns) {
      patterns = new Map();
      botBuckets.set(match.bot.id, patterns);
    }
    patterns.set(match.pattern, (patterns.get(match.pattern) ?? 0) + 1);
  }

  if (botBuckets.size > 0) {
    const scored = [...botBuckets.entries()]
      .map(([botId, patterns]) => {
        let points = 0;
        for (const count of patterns.values()) {
          points += Math.min(MAX_BUCKET_POINTS, count);
        }
        return {
          botId,
          points,
          distinctPatterns: patterns.size,
        };
      })
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.distinctPatterns !== a.distinctPatterns) return b.distinctPatterns - a.distinctPatterns;
        return a.botId.localeCompare(b.botId);
      });

    const winner = byId(scored[0].botId);
    return {
      botId: winner.id,
      botName: winner.displayName,
      tier: 4,
      reason: `voto percorsi (${scored[0].points} pt)`,
    };
  }

  return {
    botId: orchestrator.id,
    botName: orchestrator.displayName,
    tier: 4,
    reason: 'fallback orchestratore',
  };
}

/**
 * Esegue git in modo sicuro dentro rootDir.
 * @param {string[]} args
 * @param {string} rootDir
 */
function runGit(args, rootDir) {
  return execFileSync('git', args, {
    cwd: rootDir,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * Legge la cronologia git (metadati + elenco file toccati) in due sole chiamate O(1).
 * @param {string} rootDir
 */
export function parseGitHistory(rootDir = DEFAULT_ROOT_DIR) {
  let branch = 'HEAD';
  try {
    const rawBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'], rootDir).trim();
    if (rawBranch) branch = rawBranch;
  } catch {
    branch = 'N/A';
  }

  let logOut = '';
  try {
    logOut = runGit(
      ['-c', 'core.quotePath=false', 'log', '--format=%H%x1f%h%x1f%cI%x1f%an%x1f%P%x1f%s%x1f%b%x1e'],
      rootDir,
    );
  } catch {
    return { branch, commits: [] };
  }

  const commits = [];
  const commitMap = new Map();
  const records = logOut.split('\x1e');

  for (const record of records) {
    const trimmed = record.replace(/^\n+/, '');
    if (!trimmed) continue;
    const [hash, shortHash, date, author, parentsRaw, subject, body = ''] = trimmed.split('\x1f');
    if (!hash) continue;
    const parents = parentsRaw ? parentsRaw.trim().split(/\s+/).filter(Boolean) : [];
    const entry = {
      hash: hash.trim(),
      shortHash: (shortHash ?? hash.slice(0, 7)).trim(),
      date: (date ?? '').trim(),
      author: (author ?? '').trim(),
      parents,
      isMerge: parents.length > 1,
      subject: (subject ?? '').trim(),
      body: body.trim(),
      files: [],
    };
    commits.push(entry);
    commitMap.set(entry.hash, entry);
  }

  try {
    const filesOut = runGit(['-c', 'core.quotePath=false', 'log', '--name-only', '--format=COMMIT:%H'], rootDir);
    let current = null;
    for (const line of filesOut.split('\n')) {
      if (line.startsWith('COMMIT:')) {
        current = commitMap.get(line.slice(7).trim()) ?? null;
      } else if (current && line.trim()) {
        current.files.push(line.trim());
      }
    }
  } catch {
    // Fallback silenzioso se il repo non ha ancora commit con file.
  }

  return { branch, commits };
}

/**
 * Raccoglie ricorsivamente tutti i file sotto una directory (escludendo node_modules, dist, .git, .agents).
 * @param {string} dirPath
 * @param {string} rootDir
 */
function walkFiles(dirPath, rootDir) {
  if (!existsSync(dirPath)) return [];
  const results = [];
  const entries = readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === '.agents') {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rootDir));
    } else if (entry.isFile()) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

/**
 * Conta le righe di un file di testo.
 * @param {string} absPath
 */
function countLines(absPath) {
  const content = readFileSync(absPath, 'utf8');
  if (!content) return 0;
  return content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
}

/**
 * Calcola le metriche dei moduli sorgente/test/script del progetto.
 * @param {string} rootDir
 */
function collectModuleMetrics(rootDir) {
  const moduleSpecs = [
    { label: '`src/client/` (root)', dir: 'src/client', recursive: false, owner: 'Officina / UI/UX / Scintilla' },
    { label: '`src/client/bot/`', dir: 'src/client/bot', recursive: true, owner: 'Regole / Cantiere' },
    { label: '`src/server/`', dir: 'src/server', recursive: true, owner: 'Cantiere' },
    { label: '`src/shared/` (root)', dir: 'src/shared', recursive: false, owner: 'Regole / Cantiere' },
    { label: '`src/shared/abilities/`', dir: 'src/shared/abilities', recursive: true, owner: 'Regole' },
    { label: '`src/shared/characters/`', dir: 'src/shared/characters', recursive: true, owner: 'Regole' },
    { label: '`src/shared/bot/`', dir: 'src/shared/bot', recursive: true, owner: 'Regole' },
    { label: '`tests/`', dir: 'tests', recursive: true, owner: 'Bugfix' },
    { label: '`e2e/`', dir: 'e2e', recursive: true, owner: 'Bugfix' },
    { label: '`scripts/` & `tools/`', dirs: ['scripts', 'tools'], recursive: true, owner: 'Cantiere / Grafico' },
  ];

  const rows = [];
  let totalFiles = 0;
  let totalLines = 0;

  for (const spec of moduleSpecs) {
    const dirs = spec.dirs ?? [spec.dir];
    let files = [];
    for (const relDir of dirs) {
      const absDir = path.join(rootDir, relDir);
      if (!existsSync(absDir)) continue;
      if (spec.recursive) {
        files.push(...walkFiles(absDir, rootDir));
      } else {
        const entries = readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          if (entry.isFile()) {
            files.push(path.join(relDir, entry.name).replace(/\\/g, '/'));
          }
        }
      }
    }

    const codeFiles = files.filter((f) => CODE_EXTENSIONS.has(path.extname(f)));
    let loc = 0;
    for (const rel of codeFiles) {
      loc += countLines(path.join(rootDir, rel));
    }
    totalFiles += codeFiles.length;
    totalLines += loc;
    rows.push({
      label: spec.label,
      files: codeFiles.length,
      loc,
      owner: spec.owner,
    });
  }

  return { rows, totalFiles, totalLines };
}

/**
 * Conta staticamente i test Vitest (`tests/`) e Playwright (`e2e/`), più inventario SVG.
 * @param {string} rootDir
 */
function collectHealthMetrics(rootDir) {
  const countTestsInDir = (relDir, suffix) => {
    const absDir = path.join(rootDir, relDir);
    if (!existsSync(absDir)) return { files: 0, cases: 0 };
    const files = walkFiles(absDir, rootDir).filter((f) => f.endsWith(suffix));
    let cases = 0;
    for (const rel of files) {
      const text = readFileSync(path.join(rootDir, rel), 'utf8');
      const matches = text.match(/^\s*(?:it|test)\s*\(/gm);
      cases += matches ? matches.length : 0;
    }
    return { files: files.length, cases };
  };

  const unit = countTestsInDir('tests', '.test.ts');
  const e2e = countTestsInDir('e2e', '.spec.ts');

  const publicDir = path.join(rootDir, 'src/client/public');
  const svgByFolder = new Map();
  let totalSvgs = 0;
  let totalSvgBytes = 0;

  if (existsSync(publicDir)) {
    const publicFiles = walkFiles(publicDir, rootDir).filter((f) => f.endsWith('.svg'));
    for (const rel of publicFiles) {
      const subPath = rel.slice('src/client/public/'.length);
      const topFolder = subPath.includes('/') ? subPath.split('/')[0] : '(root)';
      const size = statSync(path.join(rootDir, rel)).size;
      const entry = svgByFolder.get(topFolder) ?? { count: 0, bytes: 0 };
      entry.count += 1;
      entry.bytes += size;
      svgByFolder.set(topFolder, entry);
      totalSvgs += 1;
      totalSvgBytes += size;
    }
  }

  const svgRows = [...svgByFolder.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([folder, info]) => ({ folder, count: info.count, bytes: info.bytes }));

  return { unit, e2e, svgRows, totalSvgs, totalSvgBytes };
}

/**
 * Estrae dinamicamente il riepilogo della roadmap da teams/improvements.md.
 * @param {string} rootDir
 */
export function parseImprovementsSummary(rootDir = DEFAULT_ROOT_DIR) {
  const filePath = path.join(rootDir, 'teams', 'improvements.md');
  if (!existsSync(filePath)) {
    return { total: 0, byPriority: { P0: 0, P1: 0, P2: 0, P3: 0 }, p0Items: [] };
  }
  const content = readFileSync(filePath, 'utf8');
  const byPriority = { P0: 0, P1: 0, P2: 0, P3: 0 };
  const p0Items = [];

  for (const line of content.split('\n')) {
    const match = line.match(/^\|\s*\*\*(P[0-3]-\d+)\*\*\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*([^|]+)\|\s*([^|]+)\|/);
    if (!match) continue;
    const [, id, title, files, bots] = match;
    const prio = id.slice(0, 2);
    if (prio in byPriority) byPriority[prio] += 1;
    if (prio === 'P0') {
      p0Items.push({
        id: id.trim(),
        title: title.trim(),
        files: files.trim(),
        bots: bots.trim(),
      });
    }
  }

  const total = byPriority.P0 + byPriority.P1 + byPriority.P2 + byPriority.P3;
  return { total, byPriority, p0Items };
}

/**
 * Formatta un numero con separatore migliaia italiano o semplice stringa deterministica.
 * @param {number} n
 */
function fmtInt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formatta byte in KB/MB in modo deterministico.
 * @param {number} bytes
 */
function fmtBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

/**
 * Escapa eventuali pipe nei testi Markdown per le tabelle.
 * @param {string} text
 */
function escCell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/**
 * Genera una barra ASCII deterministica proporzionale alla quota percentuale.
 * @param {number} count
 * @param {number} maxCount
 */
function renderBar(count, maxCount) {
  if (count <= 0 || maxCount <= 0) return '░';
  const width = 18;
  const filled = Math.max(1, Math.round((count / maxCount) * width));
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

/**
 * Sostituisce esclusivamente i blocchi delimitati da `<!-- AUTO:<KEY>:START -->` ... `<!-- AUTO:<KEY>:END -->`,
 * preservando integralmente la prosa curata all'esterno dei marker.
 * @param {string} template
 * @param {Record<string, string>} sections
 */
export function updateMarkedSections(template, sections) {
  let output = template;
  for (const [key, body] of Object.entries(sections)) {
    const startTag = `<!-- AUTO:${key}:START -->`;
    const endTag = `<!-- AUTO:${key}:END -->`;
    const startIdx = output.indexOf(startTag);
    const endIdx = output.indexOf(endTag);
    if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
      throw new Error(`Marker mancanti o malformati per la sezione AUTO:${key}`);
    }
    const before = output.slice(0, startIdx + startTag.length);
    const after = output.slice(endIdx);
    output = `${before}\n${body.trimEnd()}\n${after}`;
  }
  return output;
}

/**
 * Template italiano di default per PROJECT_SCHEMA.md (usato alla prima creazione).
 */
export function getDefaultTemplate() {
  return `# Schema di Progetto — Scacchi dei Discepoli

Questo documento riassume in un unico punto l'organizzazione del **team di 9 bot**, l'architettura del codice, la cronologia dei commit classificata per bot, gli hotspot del repository, lo stato dei test e la sintesi della roadmap di miglioramento.

> Le sezioni delimitate dai marker \`<!-- AUTO:*:START -->\` … \`<!-- AUTO:*:END -->\` vengono aggiornate automaticamente da [\`scripts/update-project-schema.mjs\`](./scripts/update-project-schema.mjs) tramite git hook locale (\`npm run hooks:install\`) e GitHub Actions (\`.github/workflows/update-schema.yml\`). La prosa esterna ai marker viene preservata integralmente.

---

## 1. Snapshot del Repository

<!-- AUTO:META:START -->
<!-- AUTO:META:END -->

---

## 2. Organigramma Team Bot (9 Bot)

La gerarchia rispecchia l'organigramma di governo del progetto definito in [\`teams/teams.json\`](./teams/teams.json) e documentato in [\`teams/README.md\`](./teams/README.md): **MausBot 👑** coordina gli 8 specialisti verticali.

\`\`\`mermaid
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
\`\`\`

<!-- AUTO:TEAM_TABLE:START -->
<!-- AUTO:TEAM_TABLE:END -->

---

## 3. Architettura di Sistema e Moduli

\`\`\`mermaid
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
\`\`\`

<!-- AUTO:MODULES:START -->
<!-- AUTO:MODULES:END -->

---

## 4. Classificazione Commit per Bot

Ogni commit non-schema viene attribuito in modo deterministico su 4 livelli: (1) trailer esplicito \`Bot: <Nome>\` o tag \`[Nome]\`/\`(Nome)\`, (2) merge/inizializzazione → **MausBot 👑**, (3) pattern convenzionali italiani, (4) voto sui percorsi toccati (tetto 6 pt per bot). I commit \`chore(schema):\` sono esclusi per garantire idempotenza.

<!-- AUTO:COMMIT_STATS:START -->
<!-- AUTO:COMMIT_STATS:END -->

---

## 5. Milestone PR & Ultimi Commit

<!-- AUTO:MILESTONES:START -->
<!-- AUTO:MILESTONES:END -->

---

## 6. File Hotspots (Churn)

I file modificati più spesso segnalano i punti di maggiore coordinamento tra bot (in particolare \`src/client/style.css\` e \`src/client/game.tsx\`).

<!-- AUTO:HOTSPOTS:START -->
<!-- AUTO:HOTSPOTS:END -->

---

## 7. Salute Tecnica, Test Coverage e Inventario Asset SVG

<!-- AUTO:TESTS:START -->
<!-- AUTO:TESTS:END -->

---

## 8. Sintesi Roadmap Miglioramenti

Per il backlog completo con criteri di accettazione, file/righe esatte e matrice per bot, consulta [\`teams/improvements.md\`](./teams/improvements.md).

<!-- AUTO:IMPROVEMENTS:START -->
<!-- AUTO:IMPROVEMENTS:END -->
`;
}

/**
 * Genera l'intero contenuto Markdown di PROJECT_SCHEMA.md in modo deterministico.
 * @param {{ rootDir?: string, template?: string }} [options]
 */
export function generateProjectSchema(options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT_DIR;
  const teamsConfig = loadTeamsConfig(rootDir);
  const { branch, commits: rawCommits } = parseGitHistory(rootDir);

  // Esclude i commit automatici `chore(schema):` da tutte le statistiche e dall'ancora HEAD.
  const commits = rawCommits.filter((c) => !isExcludedSchemaCommit(c, teamsConfig));
  const headCommit = commits[0] ?? null;

  const classified = commits.map((commit) => ({
    ...commit,
    classification: classifyCommit(commit, teamsConfig),
  }));

  const workCommits = classified.filter((c) => !c.isMerge);
  const mergeCommits = classified.filter((c) => c.isMerge);

  // Statistiche per bot
  const botStats = new Map();
  for (const bot of teamsConfig.allBots) {
    botStats.set(bot.id, {
      bot,
      total: 0,
      work: 0,
      merges: 0,
      fileHits: new Map(),
    });
  }

  const globalFileChurn = new Map();
  for (const entry of classified) {
    const bucket = botStats.get(entry.classification.botId);
    if (bucket) {
      bucket.total += 1;
      if (entry.isMerge) bucket.merges += 1;
      else bucket.work += 1;
      for (const f of entry.files) {
        bucket.fileHits.set(f, (bucket.fileHits.get(f) ?? 0) + 1);
      }
    }
    if (!entry.isMerge) {
      for (const f of entry.files) {
        globalFileChurn.set(f, (globalFileChurn.get(f) ?? 0) + 1);
      }
    }
  }

  const modules = collectModuleMetrics(rootDir);
  const health = collectHealthMetrics(rootDir);
  const improvements = parseImprovementsSummary(rootDir);

  // Sezione AUTO:META
  const metaSection = [
    '| Metrica | Valore |',
    '| --- | --- |',
    `| **Branch** | \`${escCell(branch)}\` |`,
    `| **Ultimo commit codice (HEAD)** | ${headCommit ? `\`${headCommit.shortHash}\` — ${escCell(headCommit.subject)}` : 'N/A'} |`,
    `| **Data snapshot (ancorata a HEAD)** | \`${headCommit ? headCommit.date : 'N/A'}\` |`,
    `| **Commit analizzati** | **${commits.length}** totali (**${workCommits.length}** lavoro, **${mergeCommits.length}** merge) |`,
    `| **Codice sorgente, test e script** | **${fmtInt(modules.totalLines)} LOC** su **${modules.totalFiles}** file |`,
    `| **Copertura test statica** | **${health.unit.cases}** test Vitest (${health.unit.files} file) + **${health.e2e.cases}** test Playwright E2E (${health.e2e.files} file) |`,
    `| **Asset SVG pubblici** | **${health.totalSvgs}** SVG (${fmtBytes(health.totalSvgBytes)}) |`,
    `| **Roadmap miglioramenti** | **${improvements.total}** interventi (P0: ${improvements.byPriority.P0}, P1: ${improvements.byPriority.P1}, P2: ${improvements.byPriority.P2}, P3: ${improvements.byPriority.P3}) |`,
  ].join('\n');

  // Sezione AUTO:TEAM_TABLE
  const teamRows = teamsConfig.allBots.map((bot) => {
    const st = botStats.get(bot.id);
    const tierLabel = bot.tier === 'orchestrator' ? 'Orchestratore' : 'Specialista';
    const topPaths = (bot.ownedPaths ?? []).slice(0, 3).map((p) => `\`${p}\``).join(', ');
    const morePaths = (bot.ownedPaths ?? []).length > 3 ? ` *(+${bot.ownedPaths.length - 3})*` : '';
    return `| **${escCell(bot.displayName)}** | ${tierLabel} | ${escCell(bot.role)} | \`${escCell(bot.model)}\` | ${topPaths}${morePaths} | **${st.total}** (${st.work}L / ${st.merges}M) | [Charter](./${bot.charterPath}) |`;
  });
  const teamTableSection = [
    '| Bot | Livello | Ruolo | Modello | Aree Principali | Commit (Lavoro/Merge) | Charter |',
    '| --- | --- | --- | --- | --- | ---: | --- |',
    ...teamRows,
  ].join('\n');

  // Sezione AUTO:MODULES
  const moduleRows = modules.rows.map(
    (m) => `| ${m.label} | ${m.files} | ${fmtInt(m.loc)} | ${escCell(m.owner)} |`,
  );
  const modulesSection = [
    '| Modulo / Directory | File | Righe (LOC) | Bot Responsabile |',
    '| --- | ---: | ---: | --- |',
    ...moduleRows,
    `| **Totale** | **${modules.totalFiles}** | **${fmtInt(modules.totalLines)}** | Team completo |`,
  ].join('\n');

  // Sezione AUTO:COMMIT_STATS
  const sortedBotStats = [...botStats.values()].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.bot.id.localeCompare(b.bot.id);
  });
  const maxTotal = Math.max(1, ...sortedBotStats.map((s) => s.total));
  const totalCommitsDenom = Math.max(1, commits.length);

  const commitStatsRows = sortedBotStats.map((s) => {
    const pct = ((s.total / totalCommitsDenom) * 100).toFixed(1);
    const topFiles = [...s.fileHits.entries()]
      .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
      .slice(0, 2)
      .map(([f]) => `\`${f}\``)
      .join(', ');
    return `| **${escCell(s.bot.displayName)}** | ${s.total} | ${s.work} | ${s.merges} | ${pct}% | \`${renderBar(s.total, maxTotal)}\` | ${topFiles || '—'} |`;
  });
  const commitStatsSection = [
    '| Bot | Totali | Lavoro | Merge | Quota | Distribuzione | File più toccati |',
    '| --- | ---: | ---: | ---: | ---: | --- | --- |',
    ...commitStatsRows,
  ].join('\n');

  // Sezione AUTO:MILESTONES
  const prMerges = mergeCommits
    .map((c) => {
      const m = c.subject.match(/Merge pull request #(\d+)\s+from\s+(\S+)/i);
      if (!m) return null;
      return {
        pr: Number(m[1]),
        branch: m[2],
        shortHash: c.shortHash,
        date: c.date.slice(0, 10),
        summary: c.body.split('\n')[0]?.trim() || c.subject,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.pr - a.pr);

  const milestonesParts = [];
  if (prMerges.length > 0) {
    milestonesParts.push('### Pull Request Integrate su `main`\n');
    milestonesParts.push('| PR | Data | Commit | Branch | Descrizione |');
    milestonesParts.push('| ---: | --- | --- | --- | --- |');
    for (const pr of prMerges) {
      milestonesParts.push(
        `| **#${pr.pr}** | ${pr.date} | \`${pr.shortHash}\` | \`${escCell(pr.branch)}\` | ${escCell(pr.summary)} |`,
      );
    }
    milestonesParts.push('');
  }

  milestonesParts.push('### Ultimi 15 Commit di Lavoro\n');
  milestonesParts.push('| Commit | Data | Bot | Livello | Oggetto |');
  milestonesParts.push('| --- | --- | --- | ---: | --- |');
  for (const c of workCommits.slice(0, 15)) {
    milestonesParts.push(
      `| \`${c.shortHash}\` | ${c.date.slice(0, 10)} | **${escCell(c.classification.botName)}** | T${c.classification.tier} | ${escCell(c.subject)} |`,
    );
  }
  const milestonesSection = milestonesParts.join('\n');

  // Sezione AUTO:HOTSPOTS
  const hotspots = [...globalFileChurn.entries()]
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
    .slice(0, 15);
  const hotspotsRows = hotspots.map(([filePath, count]) => {
    const owner = resolveFileOwner(filePath, teamsConfig);
    return `| \`${escCell(filePath)}\` | **${count}** | ${owner ? escCell(owner.displayName) : '—'} |`;
  });
  const hotspotsSection =
    hotspotsRows.length > 0
      ? ['| File | Commit di Lavoro | Bot Proprietario |', '| --- | ---: | --- |', ...hotspotsRows].join('\n')
      : '_Nessun dato di churn disponibile._';

  // Sezione AUTO:TESTS
  const svgTableRows = health.svgRows.map((r) => {
    const folderLabel = r.folder === '(root)' ? 'src/client/public/' : `src/client/public/${r.folder}/`;
    return `| \`${folderLabel}\` | ${r.count} | ${fmtBytes(r.bytes)} |`;
  });
  const testsSection = [
    '### Suite di Test',
    '',
    '| Suite | File | Test (`it`/`test`) | Bot Responsabile |',
    '| --- | ---: | ---: | --- |',
    `| Vitest Unit & Integrazione (\`tests/\`) | ${health.unit.files} | **${health.unit.cases}** | Bugfix |`,
    `| Playwright E2E (\`e2e/\`) | ${health.e2e.files} | **${health.e2e.cases}** | Bugfix |`,
    '',
    '### Inventario Asset SVG (`src/client/public/`)',
    '',
    '| Cartella | File SVG | Dimensione Totale |',
    '| --- | ---: | ---: |',
    ...svgTableRows,
    `| **Totale SVG** | **${health.totalSvgs}** | **${fmtBytes(health.totalSvgBytes)}** |`,
  ].join('\n');

  // Sezione AUTO:IMPROVEMENTS
  const impParts = [
    '| Priorità | Interventi | Focus Principale |',
    '| --- | ---: | --- |',
    `| 🔴 **P0** (Critici) | **${improvements.byPriority.P0}** | Persistenza partite su disco, leak stanze, asset OG/favicon, hardening HTTP/WS |`,
    `| 🟠 **P1** (Alta) | **${improvements.byPriority.P1}** | Zombie WS, leak voti spettatori, regole \`capturedOwn\`/arrocco, timeout Stockfish, animazioni e a11y |`,
    `| 🟡 **P2** (Media) | **${improvements.byPriority.P2}** | Caching/SVGO asset, deduplicazione payload abilità, modularizzazione \`game.tsx\`/\`style.css\`, audio & PGN |`,
    `| 🟢 **P3** (Strategica) | **${improvements.byPriority.P3}** | Linter CI, eval bar post-partita, espansione enigmi/tutorial, export profilo JSON |`,
    `| **Totale** | **${improvements.total}** | Vedi dettaglio completo in [\`teams/improvements.md\`](./teams/improvements.md) |`,
  ];

  if (improvements.p0Items.length > 0) {
    impParts.push('', '### Azioni P0 Prioritarie', '');
    impParts.push('| ID | Intervento | Bot Responsabili |');
    impParts.push('| --- | --- | --- |');
    for (const item of improvements.p0Items) {
      impParts.push(`| **${item.id}** | ${escCell(item.title)} | ${item.bots} |`);
    }
  }
  const improvementsSection = impParts.join('\n');

  const schemaPath = path.join(rootDir, 'PROJECT_SCHEMA.md');
  const template =
    options.template ?? (existsSync(schemaPath) ? readFileSync(schemaPath, 'utf8') : getDefaultTemplate());

  return updateMarkedSections(template, {
    META: metaSection,
    TEAM_TABLE: teamTableSection,
    MODULES: modulesSection,
    COMMIT_STATS: commitStatsSection,
    MILESTONES: milestonesSection,
    HOTSPOTS: hotspotsSection,
    TESTS: testsSection,
    IMPROVEMENTS: improvementsSection,
  });
}

/**
 * Entrypoint CLI: supporta default (scrittura), `--check` e `--stdout`.
 * @param {string[]} args
 * @param {string} [rootDir]
 */
export function runCli(args = [], rootDir = DEFAULT_ROOT_DIR) {
  const isCheck = args.includes('--check');
  const isStdout = args.includes('--stdout');
  const targetPath = path.join(rootDir, 'PROJECT_SCHEMA.md');

  const generated = generateProjectSchema({ rootDir });

  if (isStdout) {
    process.stdout.write(generated);
    return 0;
  }

  if (isCheck) {
    if (!existsSync(targetPath)) {
      console.error('PROJECT_SCHEMA.md non esiste. Esegui `npm run schema:update`.');
      return 1;
    }
    const current = readFileSync(targetPath, 'utf8');
    if (current !== generated) {
      console.error('PROJECT_SCHEMA.md non è aggiornato rispetto allo stato del repository. Esegui `npm run schema:update`.');
      return 1;
    }
    console.log('PROJECT_SCHEMA.md è aggiornato.');
    return 0;
  }

  const current = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null;
  if (current !== generated) {
    writeFileSync(targetPath, generated, 'utf8');
    console.log('PROJECT_SCHEMA.md aggiornato.');
  } else {
    console.log('PROJECT_SCHEMA.md già aggiornato (nessuna modifica).');
  }
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const code = runCli(process.argv.slice(2));
  process.exit(code);
}
