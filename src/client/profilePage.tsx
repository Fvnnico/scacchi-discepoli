import { useMemo, useRef, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import type { BaseAbilityId } from '../shared/discepoli-types.ts';
import { BOT_LEVELS } from './bot/levels.ts';
import { ACHIEVEMENTS, getUnlockedAchievements, replaceUnlockedAchievements } from './achievements.ts';
import { navigate } from './app.tsx';
import { CodexButton } from './codex.tsx';
import { characterArtUrl } from './pieceIdentity.ts';
import {
  exportProfileJson,
  favoriteCharacterId,
  getProfile,
  parseProfileBackup,
  saveProfile,
  totalGames,
} from './profile.ts';
import { getName, saveName } from './storage.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

export const ProfilePage = () => {
  const [profile, setProfile] = useState(() => getProfile());
  const [unlocked, setUnlocked] = useState(() => getUnlockedAchievements());
  const [nome, setNome] = useState(() => getName() || 'Giocatore');
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const json = exportProfileJson(profile, unlocked, getName() || undefined);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scacchi-discepoli-profilo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ ok: true, text: 'Profilo esportato in JSON.' });
  };

  const handleImportFile = async (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const raw = await file.text();
    const parsed = parseProfileBackup(raw);
    if (!parsed.ok) {
      setBackupMsg({ ok: false, text: parsed.error });
      return;
    }
    if (!window.confirm('Sovrascrivere il profilo e i traguardi locali con questo backup JSON?')) {
      return;
    }
    saveProfile(parsed.data.profile);
    const restoredUnlocked = replaceUnlockedAchievements(parsed.data.achievements);
    if (parsed.data.name) {
      saveName(parsed.data.name);
      setNome(parsed.data.name);
    }
    setProfile(parsed.data.profile);
    setUnlocked(restoredUnlocked);
    setBackupMsg({ ok: true, text: 'Backup importato con successo!' });
  };

  const totals = useMemo(() => totalGames(profile), [profile]);
  const winRate = totals.played > 0 ? Math.round((totals.won / totals.played) * 100) : 0;
  const favId = useMemo(() => favoriteCharacterId(profile), [profile]);
  const favChar = favId ? CHARACTERS[favId] : null;

  const abilityRows = useMemo(() => {
    return (Object.entries(profile.abilities) as Array<[BaseAbilityId, { used: number; won: number }]>)
      .filter(([, s]) => s && s.used > 0)
      .sort((a, b) => b[1].used - a[1].used);
  }, [profile]);

  const unlockedCount = Object.keys(unlocked).length;

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" type="button" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark">
          Scacchi dei <span class="accent">Discepoli</span>
        </span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" type="button" onClick={() => navigate('/gioca')}>
            Gioca
          </button>
        </div>
      </header>

      <main class="play-page profile-page">
        <section class="card profile-hero">
          <div class="profile-hero-head">
            <div>
              <p class="puzzle-kicker">Profilo locale · salvato nel browser</p>
              <h1 class="profile-name">{nome}</h1>
              <div class="profile-backup-actions">
                <button type="button" class="ghost-button" onClick={handleExport} data-testid="profile-export">
                  Esporta profilo (.json)
                </button>
                <button
                  type="button"
                  class="ghost-button"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="profile-import"
                >
                  Importa profilo (.json)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  class="sr-only"
                  aria-label="Seleziona file JSON di backup del profilo"
                  onChange={(e) => void handleImportFile(e)}
                />
              </div>
              {backupMsg ? (
                <p class={backupMsg.ok ? 'hint' : 'error'} style="margin-top:6px">
                  {backupMsg.text}
                </p>
              ) : null}
            </div>
            {favChar ? (
              <div class="fav-disciple">
                <img src={characterArtUrl('white', favChar.role, favChar.pair)} alt="" width="56" height="56" />
                <div>
                  <span class="label">Discepolo preferito</span>
                  <strong>{favChar.nameByColor?.white ?? favChar.name}</strong>
                  <span class="hint">{NOME_RUOLO[favChar.role]}</span>
                </div>
              </div>
            ) : null}
          </div>

          <div class="kpi-row">
            <div class="kpi-tile">
              <span class="kpi-val" data-testid="stat-played">{totals.played}</span>
              <span class="kpi-lab">Partite</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-val" data-testid="stat-won">{totals.won}</span>
              <span class="kpi-lab">Vittorie ({winRate}%)</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-val">{profile.bestStreak}</span>
              <span class="kpi-lab">Serie migliore</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-val">{profile.puzzlesSolved.length}</span>
              <span class="kpi-lab">Enigmi risolti</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-val">{profile.stormBest}</span>
              <span class="kpi-lab">Record Tempesta</span>
            </div>
          </div>
        </section>

        <section class="profile-grid">
          <div class="card">
            <h2>Statistiche per modalità</h2>
            <table class="stat-table">
              <thead>
                <tr>
                  <th>Modalità</th>
                  <th>Partite</th>
                  <th>Vinte</th>
                  <th>Patte</th>
                  <th>Perse</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Discepoli', profile.modes.discepoli],
                    ['Classica', profile.modes.classic],
                    ['Modalità Caos', profile.modes.caos],
                    ['Contro il Bot', profile.modes.bot],
                  ] as const
                ).map(([label, m]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>{m.played}</td>
                    <td>{m.won}</td>
                    <td>{m.drawn}</td>
                    <td>{m.lost}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 style="margin-top:18px">Livelli Stockfish battuti</h3>
            <div class="chips" style="margin-top:8px">
              {BOT_LEVELS.map((lvl) => {
                const beaten = profile.botLevelsBeaten.includes(lvl.id);
                return (
                  <span key={lvl.id} class={`chip ${beaten ? 'is-on' : 'is-unbeaten'}`}>
                    {beaten ? '✓ ' : ''}{lvl.nome}
                  </span>
                );
              })}
            </div>
          </div>

          <div class="card">
            <h2>Abilità più usate</h2>
            {abilityRows.length === 0 ? (
              <div class="empty-stat-box">
                <p class="hint">Gioca qualche partita in modalità Discepoli per vedere le tue statistiche per carta.</p>
                <button type="button" class="primary" onClick={() => navigate('/gioca')}>
                  Gioca ora
                </button>
              </div>
            ) : (
              <div class="ability-stats">
                {abilityRows.map(([aid, stat]) => {
                  const pct = Math.round((stat.won / stat.used) * 100);
                  const mod = ABILITIES[aid];
                  return (
                    <div class="ability-stat-row" key={aid}>
                      <div class="ability-stat-top">
                        <strong>{NOME_ABILITA[aid] ?? aid}</strong>
                        <span>{stat.used} partite · {pct}% vittorie</span>
                      </div>
                      <div class="ability-bar-track" title={mod?.text}>
                        <div class="ability-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section class="card">
          <div class="row" style="justify-content:space-between;align-items:center">
            <h2>Traguardi del Codex</h2>
            <span class="hint" data-testid="achievements-count">
              {unlockedCount} / {ACHIEVEMENTS.length} sbloccati
            </span>
          </div>
          <div class="badge-grid">
            {ACHIEVEMENTS.map((a) => {
              const isUnlocked = Boolean(unlocked[a.id]);
              return (
                <article
                  key={a.id}
                  class={`badge-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`}
                  data-achievement={a.id}
                >
                  <img src={a.badgeUrl} alt="" width="56" height="56" loading="lazy" />
                  <div>
                    <p class="badge-title">{a.title}</p>
                    <p class="badge-desc">{a.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
