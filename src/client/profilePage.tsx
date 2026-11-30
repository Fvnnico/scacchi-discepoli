import { useEffect, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import type { AbilityId } from '../shared/discepoli-types.ts';
import { loadAchievements } from './achievements.ts';
import { AchievementsGrid } from './achievementBadge.tsx';
import { navigate } from './app.tsx';
import { BOT_LEVELS } from './bot/levels.ts';
import { bot } from './bot/manager.ts';
import { CodexButton } from './codex.tsx';
import { characterArtUrl } from './pieceIdentity.ts';
import {
  favoriteCharacterId,
  loadProfile,
  winRatePercent,
  type PlayerProfile,
  type ProfileMode,
} from './profile.ts';
import { getName } from './storage.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

const MODE_LABELS: Array<{ id: ProfileMode; label: string }> = [
  { id: 'discepoli', label: 'Discepoli' },
  { id: 'classic', label: 'Classica' },
  { id: 'caos', label: 'Caos' },
  { id: 'bot', label: 'Contro il Bot' },
];

export const ProfilePage = () => {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [unlocked, setUnlocked] = useState(() => loadAchievements());
  const playerName = getName().trim() || 'Giocatore';

  useEffect(() => {
    bot.stop();
    setProfile(loadProfile());
    setUnlocked(loadAchievements());
  }, []);

  const favCharId = favoriteCharacterId(profile);
  const favChar = favCharId ? CHARACTERS[favCharId] : null;
  const favCharStat = favCharId ? profile.characters[favCharId] : null;

  const abilityRows = (Object.keys(ABILITIES) as AbilityId[])
    .map((id) => ({
      id,
      name: NOME_ABILITA[id],
      stat: profile.abilities[id] ?? { games: 0, wins: 0, uses: 0 },
    }))
    .filter((row) => row.stat.uses > 0)
    .sort((a, b) => b.stat.games - a.stat.games || b.stat.wins - a.stat.wins);

  const wr = winRatePercent(profile.wins, profile.totalGames);

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" type="button" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark small">Profilo</span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" type="button" onClick={() => navigate('/lobby')}>
            Stanze aperte
          </button>
        </div>
      </header>

      <main class="home profile-main">
        <section class="profile-hero">
          <div>
            <h1 class="lede small">{playerName}</h1>
            <p class="hint">Statistiche locali salvate su questo browser.</p>
          </div>
          <button class="btn btn-primary" type="button" onClick={() => navigate('/gioca')}>
            Nuova partita
          </button>
        </section>

        <section class="kpi-grid" aria-label="Riepilogo statistiche">
          <article class="card kpi-card">
            <span class="kpi-label">Partite</span>
            <strong class="kpi-value" data-testid="kpi-games">{profile.totalGames}</strong>
            <span class="kpi-sub">{profile.losses} S · {profile.draws} P</span>
          </article>
          <article class="card kpi-card">
            <span class="kpi-label">Vittorie</span>
            <strong class="kpi-value" data-testid="kpi-wins">{profile.wins}</strong>
            <span class="kpi-sub">Serie attuale: {profile.currentStreak}</span>
          </article>
          <article class="card kpi-card">
            <span class="kpi-label">% Vittoria</span>
            <strong class="kpi-value" data-testid="kpi-winrate">{wr}%</strong>
            <span class="kpi-sub">Su tutte le modalità</span>
          </article>
          <article class="card kpi-card">
            <span class="kpi-label">Serie migliore</span>
            <strong class="kpi-value" data-testid="kpi-streak">{profile.bestStreak}</strong>
            <span class="kpi-sub">Vittorie consecutive</span>
          </article>
        </section>

        <section class="profile-two-col">
          <article class="card profile-fav">
            <h2 class="section-title">Discepolo preferito</h2>
            {favChar && favCharStat ? (
              <div class="fav-body">
                <div class="portrait fav-portrait">
                  <img
                    src={characterArtUrl('white', favChar.role, favChar.pair)}
                    alt={favChar.nameByColor?.white ?? favChar.name}
                  />
                </div>
                <div>
                  <p class="fav-name">{favChar.nameByColor?.white ?? favChar.name}</p>
                  <p class="hint">{NOME_RUOLO[favChar.role] ?? favChar.role}</p>
                  <p class="fav-meta">
                    {favCharStat.games} {favCharStat.games === 1 ? 'partita' : 'partite'} ·{' '}
                    {winRatePercent(favCharStat.wins, favCharStat.games)}% vittorie
                  </p>
                </div>
              </div>
            ) : (
              <p class="hint">Gioca una partita in modalità Discepoli per scoprire il tuo Discepolo preferito.</p>
            )}
          </article>

          <article class="card profile-modes">
            <h2 class="section-title">Per modalità</h2>
            <div class="mode-stats-list">
              {MODE_LABELS.map((m) => {
                const s = profile.byMode[m.id];
                return (
                  <div class="mode-stat-row" key={m.id}>
                    <span class="mode-stat-name">{m.label}</span>
                    <span class="mode-stat-numbers">
                      {s.games} partite · {s.wins}V / {s.draws}P / {s.losses}S ({winRatePercent(s.wins, s.games)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </article>
        </section>

        <section class="card profile-abilities">
          <h2 class="section-title">Rendimento abilità</h2>
          {abilityRows.length === 0 ? (
            <p class="hint">Nessuna abilità usata finora. Gioca in modalità Discepoli per vedere le percentuali.</p>
          ) : (
            <div class="ability-bars">
              {abilityRows.map((row) => {
                const pct = winRatePercent(row.stat.wins, row.stat.games);
                return (
                  <div class="ability-bar-row" key={row.id}>
                    <div class="ability-bar-head">
                      <span class="ability-bar-name">{row.name}</span>
                      <span class="hint">
                        {row.stat.wins}/{row.stat.games} vittorie ({pct}%) · {row.stat.uses} usi
                      </span>
                    </div>
                    <div class="ability-bar-track" aria-hidden="true">
                      <div class="ability-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section class="card profile-bots">
          <h2 class="section-title">Livelli Stockfish battuti</h2>
          <div class="bot-badges">
            {BOT_LEVELS.map((lvl) => {
              const beaten = profile.botLevelsBeaten.includes(lvl.id);
              return (
                <div class={`bot-badge ${beaten ? 'is-beaten' : ''}`} key={lvl.id}>
                  <span class="bot-badge-lvl">Lv. {lvl.id}</span>
                  <span class="bot-badge-name">{lvl.nome}</span>
                  <span class="bot-badge-state">{beaten ? '✓ Battuto' : '—'}</span>
                </div>
              );
            })}
          </div>
        </section>

        <AchievementsGrid unlocked={unlocked} />
      </main>

      <footer class="footer">
        <span>Scacchiera e regole da lichess · GPL-3.0</span>
      </footer>
    </div>
  );
};
