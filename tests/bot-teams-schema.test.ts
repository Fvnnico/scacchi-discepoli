import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error — modulo ESM JavaScript zero-dipendenze senza dichiarazioni .d.ts
import { classifyCommit, generateProjectSchema, isExcludedSchemaCommit, loadTeamsConfig, parseImprovementsSummary, updateMarkedSections } from '../scripts/update-project-schema.mjs';

interface BotEntry {
  id: string;
  name: string;
  displayName: string;
  tier: 'orchestrator' | 'specialist';
  role: string;
  roleLabelFromImage: string;
  model: string;
  badgeColor: string;
  charterPath: string;
  responsibilities: string[];
  ownedPaths: string[];
  handoffTo: string[];
}

interface TeamsConfig {
  project: string;
  version: string;
  language: string;
  orchestrator: BotEntry;
  specialists: BotEntry[];
  allBots: BotEntry[];
  commitConvention: {
    trailer: string;
    subjectFormats: string[];
    excludedPrefixes: string[];
  };
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tempDirs: string[] = [];

const makeTempDir = (prefix = 'scacchi-schema-'): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('registro team di bot (teams/teams.json)', () => {
  const config = loadTeamsConfig(ROOT) as TeamsConfig;

  it('rispecchia esattamente gerarchia, nomi, ruoli e modelli di image.png', () => {
    expect(config.project).toBe('scacchi-discepoli');
    expect(config.language).toBe('it');
    expect(config.orchestrator.id).toBe('mausbot');
    expect(config.orchestrator.displayName).toBe('MausBot 👑');
    expect(config.orchestrator.roleLabelFromImage).toBe('Capo di gabinetto');
    expect(config.orchestrator.model).toBe('Claude Opus 5.5');
    expect(config.orchestrator.tier).toBe('orchestrator');

    const expectedSpecialists = [
      { id: 'scintilla', name: 'Scintilla', roleImg: 'Sviluppatore Game Feel e S...', model: 'Claude Sonnet 5' },
      { id: 'officina', name: 'Officina', roleImg: 'Sviluppatore Frontend (UX s...', model: 'Claude Sonnet 5' },
      { id: 'scout', name: 'Scout', roleImg: 'Analista Prodotto e Ricerca ...', model: 'Claude Opus 5.5' },
      { id: 'bugfix', name: 'Bugfix', roleImg: 'QA e Risoluzione Bug', model: 'Claude Sonnet 5.5' },
      { id: 'regole', name: 'Regole', roleImg: 'Game Designer e Motore R...', model: 'Claude Sonnet 5.5' },
      { id: 'grafico', name: 'Grafico', roleImg: 'Grafico e Illustratore SVG', model: 'Claude Opus 5.5' },
      { id: 'ui-ux-designer', name: 'UI/UX Designer', roleImg: 'Designer UI/UX', model: 'Claude Sonnet 5.5' },
      { id: 'cantiere', name: 'Cantiere', roleImg: 'Sviluppatore Full-Stack', model: 'Claude Sonnet 5.5' },
    ];

    expect(config.specialists).toHaveLength(8);
    for (const [idx, exp] of expectedSpecialists.entries()) {
      const bot = config.specialists[idx];
      expect(bot.id).toBe(exp.id);
      expect(bot.name).toBe(exp.name);
      expect(bot.roleLabelFromImage).toBe(exp.roleImg);
      expect(bot.model).toBe(exp.model);
      expect(bot.tier).toBe('specialist');
      expect(bot.badgeColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(bot.responsibilities.length).toBeGreaterThanOrEqual(3);
      expect(bot.handoffTo.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('ogni ownedPath corrisponde a un file o directory realmente esistente nel repository', () => {
    for (const bot of config.allBots) {
      expect(bot.ownedPaths.length).toBeGreaterThan(0);
      for (const pattern of bot.ownedPaths) {
        const cleanPath = pattern.replace(/\/\*\*$/, '').replace(/\/\*$/, '');
        const abs = join(ROOT, cleanPath);
        expect(existsSync(abs), `ownedPath inesistente per ${bot.id}: ${pattern}`).toBe(true);
      }
    }
  });

  it('tutti i 9 charter in teams/charters/*.md esistono e contengono le sezioni obbligatorie', () => {
    const requiredHeadings = [
      '## Ruolo',
      '## Modello',
      '## Posizione in gerarchia',
      '## Responsabilità',
      '## Aree di competenza / Owned Paths',
      '## Protocollo di handoff e collaborazione',
      '## Checklist di qualità',
    ];

    for (const bot of config.allBots) {
      const absCharter = join(ROOT, bot.charterPath);
      expect(existsSync(absCharter), `Charter mancante: ${bot.charterPath}`).toBe(true);
      const content = readFileSync(absCharter, 'utf8');
      expect(content).toContain(bot.model);
      for (const heading of requiredHeadings) {
        expect(content, `Heading "${heading}" mancante in ${bot.charterPath}`).toContain(heading);
      }
    }
  });

  it('teams/improvements.md copre tutti i 23 interventi prioritizzati P0–P3 e cita tutti i 9 bot', () => {
    const summary = parseImprovementsSummary(ROOT);
    expect(summary.total).toBe(23);
    expect(summary.byPriority).toEqual({ P0: 4, P1: 7, P2: 8, P3: 4 });
    expect(summary.p0Items.map((i: { id: string }) => i.id)).toEqual(['P0-1', 'P0-2', 'P0-3', 'P0-4']);

    const content = readFileSync(join(ROOT, 'teams', 'improvements.md'), 'utf8');
    for (const bot of config.allBots) {
      expect(content, `Bot mancante in teams/improvements.md: ${bot.name}`).toContain(bot.name);
    }
  });
});

describe('classificatore commit a 4 livelli (classifyCommit)', () => {
  const config = loadTeamsConfig(ROOT) as TeamsConfig;

  it('Livello 1: riconosce il trailer Bot: <Nome> e i tag [Nome] / (Nome) per tutti i 9 bot', () => {
    for (const bot of config.allBots) {
      const viaTrailer = classifyCommit(
        { subject: 'feat: aggiornamento generico', body: `Dettagli\n\nBot: ${bot.name}`, files: [] },
        config,
      );
      expect(viaTrailer.botId).toBe(bot.id);
      expect(viaTrailer.tier).toBe(1);

      const viaBrackets = classifyCommit(
        { subject: `feat: intervento [${bot.name}]`, body: '', files: [] },
        config,
      );
      expect(viaBrackets.botId).toBe(bot.id);
      expect(viaBrackets.tier).toBe(1);

      const viaParens = classifyCommit(
        { subject: `wip: lavoro in corso (${bot.name})`, body: '', files: [] },
        config,
      );
      expect(viaParens.botId).toBe(bot.id);
      expect(viaParens.tier).toBe(1);
    }
  });

  it('Livello 2: attribuisce merge commit e Initial commit a MausBot', () => {
    const merge = classifyCommit(
      { subject: 'Merge pull request #12 from Fvnnico/fix', parents: ['aaa', 'bbb'], files: ['Dockerfile'] },
      config,
    );
    expect(merge.botId).toBe('mausbot');
    expect(merge.tier).toBe(2);

    const init = classifyCommit({ subject: 'Initial commit', parents: [], files: ['README.md'] }, config);
    expect(init.botId).toBe('mausbot');
    expect(init.tier).toBe(2);
  });

  it('Livello 3: classifica i pattern convenzionali italiani ad alto segnale', () => {
    expect(classifyCommit({ subject: 'fix: risolve race condition WS', files: [] }, config)).toMatchObject({
      botId: 'bugfix',
      tier: 3,
    });
    expect(classifyCommit({ subject: 'balance: nerf Ban evasion', files: [] }, config)).toMatchObject({
      botId: 'regole',
      tier: 3,
    });
    expect(classifyCommit({ subject: 'feat(assets): 20 sigilli Codex', files: [] }, config)).toMatchObject({
      botId: 'grafico',
      tier: 3,
    });
    expect(classifyCommit({ subject: 'feat: anima le bolle delle emote', files: [] }, config)).toMatchObject({
      botId: 'scintilla',
      tier: 3,
    });
    expect(classifyCommit({ subject: 'style(ux): polish mobile topbar', files: [] }, config)).toMatchObject({
      botId: 'ui-ux-designer',
      tier: 3,
    });
    expect(
      classifyCommit({ subject: 'aggiorna documentazione', files: ['README.md', 'teams/improvements.md'] }, config),
    ).toMatchObject({
      botId: 'scout',
      tier: 3,
    });
  });

  it('Livello 4: applica voto per bucket (botId, pattern) con tetto a 6 punti senza tie-break su rawCount', () => {
    // 12 SVG nello stesso bucket (src/client/public/** -> 6 pt) vs 2 file di Officina (2 pt) -> vince Grafico
    const svgBulk = classifyCommit(
      {
        subject: 'feat: aggiornamento generale',
        files: [
          ...Array.from({ length: 12 }, (_, i) => `src/client/public/badges/b${i}.svg`),
          'src/client/board.tsx',
          'src/client/game.tsx',
        ],
      },
      config,
    );
    expect(svgBulk.botId).toBe('grafico');
    expect(svgBulk.tier).toBe(4);

    // 20 SVG sotto src/client/public/pieces/discepoli/ (1 bucket -> 6 pt) + 7 file Officina su pattern distinti (7 pt) -> vince Officina
    const officinaBeatsBulkSvg = classifyCommit(
      {
        subject: 'feat: integrazione completa discepoli nel client',
        files: [
          ...Array.from({ length: 20 }, (_, i) => `src/client/public/pieces/discepoli/p${i}.svg`),
          'src/client/app.tsx',
          'src/client/board.tsx',
          'src/client/game.tsx',
          'src/client/play.tsx',
          'src/client/lobby.tsx',
          'src/client/codex.tsx',
          'src/client/recap.tsx',
        ],
      },
      config,
    );
    expect(officinaBeatsBulkSvg.botId).toBe('officina');
    expect(officinaBeatsBulkSvg.tier).toBe(4);

    // 20 SVG sotto src/client/public/cards/ (1 bucket -> 6 pt) + 7 file Cantiere (src/server/* = 5 pt + package.json = 1 pt + Dockerfile = 1 pt -> 7 pt) -> vince Cantiere
    const cantiereBeatsBulkSvg = classifyCommit(
      {
        subject: 'feat: rilascio server, deploy e carte',
        files: [
          ...Array.from({ length: 20 }, (_, i) => `src/client/public/cards/c${i}.svg`),
          'src/server/game.ts',
          'src/server/http.ts',
          'src/server/hub.ts',
          'src/server/ids.ts',
          'src/server/store.ts',
          'package.json',
          'Dockerfile',
        ],
      },
      config,
    );
    expect(cantiereBeatsBulkSvg.botId).toBe('cantiere');
    expect(cantiereBeatsBulkSvg.tier).toBe(4);
  });

  it('identifica correttamente i commit chore(schema): da escludere', () => {
    expect(isExcludedSchemaCommit({ subject: 'chore(schema): aggiorna PROJECT_SCHEMA.md [skip ci]' }, config)).toBe(
      true,
    );
    expect(isExcludedSchemaCommit({ subject: 'CHORE(SCHEMA): rigenera' }, config)).toBe(true);
    expect(isExcludedSchemaCommit({ subject: 'feat: nuova abilità' }, config)).toBe(false);
  });
});

describe('generatore PROJECT_SCHEMA.md e preservazione marker', () => {
  it('preserva la prosa curata esterna ai marker AUTO:*', () => {
    const customTemplate = [
      '# Intestazione personalizzata',
      'Nota manuale da preservare.',
      '<!-- AUTO:META:START -->',
      'vecchio contenuto',
      '<!-- AUTO:META:END -->',
      'Footer manuale intoccabile.',
    ].join('\n');

    const updated = updateMarkedSections(customTemplate, { META: '| A | B |' });
    expect(updated).toContain('Nota manuale da preservare.');
    expect(updated).toContain('Footer manuale intoccabile.');
    expect(updated).toContain('| A | B |');
    expect(updated).not.toContain('vecchio contenuto');
  });

  it('è 100% idempotente byte-per-byte e allineato con --check e --stdout', () => {
    const run1 = generateProjectSchema({ rootDir: ROOT });
    const run2 = generateProjectSchema({ rootDir: ROOT });
    expect(run1).toBe(run2);

    const stdout = execFileSync('node', [join(ROOT, 'scripts', 'update-project-schema.mjs'), '--stdout'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(stdout).toBe(run1);
    expect(stdout).toContain('flowchart LR');
    expect(stdout).toContain('MausBot 👑');
    expect(stdout).toContain('Claude Sonnet 5');
    expect(stdout).toContain('Claude Opus 5.5');
    expect(stdout).toContain('teams/improvements.md');

    const checkOut = execFileSync('node', [join(ROOT, 'scripts', 'update-project-schema.mjs'), '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(checkOut).toContain('aggiornato');
  });
});

describe('hook locale .githooks/post-commit in repository git isolato', () => {
  const hookSrc = join(ROOT, '.githooks', 'post-commit');

  it('è presente ed eseguibile (permessi +x)', () => {
    expect(existsSync(hookSrc)).toBe(true);
    const mode = statSync(hookSrc).mode;
    expect(mode & 0o111).toBeGreaterThan(0);
  });

  it('aggiorna PROJECT_SCHEMA.md su un commit normale e ignora i commit chore(schema): senza loop', () => {
    const repoDir = makeTempDir('scacchi-hook-');
    const git = (args: string[], envExtra: Record<string, string> = {}) =>
      execFileSync('git', args, {
        cwd: repoDir,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Test Bot',
          GIT_AUTHOR_EMAIL: 'bot@example.test',
          GIT_COMMITTER_NAME: 'Test Bot',
          GIT_COMMITTER_EMAIL: 'bot@example.test',
          ...envExtra,
        },
      });

    // Copia minima di teams/, scripts/update-project-schema.mjs e .githooks/post-commit
    mkdirSync(join(repoDir, 'teams', 'charters'), { recursive: true });
    mkdirSync(join(repoDir, 'scripts'), { recursive: true });
    mkdirSync(join(repoDir, '.githooks'), { recursive: true });
    mkdirSync(join(repoDir, 'src', 'server'), { recursive: true });

    copyFileSync(join(ROOT, 'teams', 'teams.json'), join(repoDir, 'teams', 'teams.json'));
    copyFileSync(join(ROOT, 'teams', 'improvements.md'), join(repoDir, 'teams', 'improvements.md'));
    copyFileSync(
      join(ROOT, 'scripts', 'update-project-schema.mjs'),
      join(repoDir, 'scripts', 'update-project-schema.mjs'),
    );
    copyFileSync(hookSrc, join(repoDir, '.githooks', 'post-commit'));
    writeFileSync(join(repoDir, 'src', 'server', 'main.ts'), 'export const ok = true;\n', 'utf8');

    git(['init', '-b', 'main']);
    git(['config', 'core.hooksPath', '.githooks']);
    git(['add', '.']);
    git(['commit', '-m', 'feat(server): bootstrap iniziale\n\nBot: Cantiere']);

    // L'hook post-commit deve aver generato PROJECT_SCHEMA.md
    const schemaFile = join(repoDir, 'PROJECT_SCHEMA.md');
    expect(existsSync(schemaFile)).toBe(true);
    const schemaAfterCodeCommit = readFileSync(schemaFile, 'utf8');
    expect(schemaAfterCodeCommit).toContain('feat(server): bootstrap iniziale');
    expect(schemaAfterCodeCommit).toContain('**Cantiere**');

    // Committare lo schema con prefisso `chore(schema):` non deve alterare il contenuto né l'ancora HEAD
    git(['add', 'PROJECT_SCHEMA.md']);
    git(['commit', '-m', 'chore(schema): aggiorna PROJECT_SCHEMA.md [skip ci]']);

    const schemaAfterBotCommit = generateProjectSchema({ rootDir: repoDir });
    expect(schemaAfterBotCommit).toBe(schemaAfterCodeCommit);

    // Anche un commit mixed-case `Chore(schema):` viene ignorato dall'hook e dallo schema
    writeFileSync(join(repoDir, 'PROJECT_SCHEMA.md'), `${schemaAfterCodeCommit}\n<!-- marker-test -->\n`, 'utf8');
    git(['add', 'PROJECT_SCHEMA.md']);
    git(['commit', '-m', 'Chore(schema): test mixed-case skip']);
    expect(readFileSync(schemaFile, 'utf8')).toContain('<!-- marker-test -->');

    // Ripristina lo schema e verifica --check === 0
    writeFileSync(schemaFile, schemaAfterCodeCommit, 'utf8');
    const check = execFileSync('node', [join(repoDir, 'scripts', 'update-project-schema.mjs'), '--check'], {
      cwd: repoDir,
      encoding: 'utf8',
    });
    expect(check).toContain('aggiornato');
  });
});
