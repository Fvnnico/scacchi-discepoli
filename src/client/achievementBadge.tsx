import { useState } from 'preact/hooks';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_MAP,
  badgeImageUrl,
  type AchievementDef,
  type AchievementId,
  type UnlockedAchievements,
} from './achievements.ts';

export const BadgeIcon = ({
  id,
  unlocked,
  size = 44,
}: {
  id: AchievementId;
  unlocked: boolean;
  size?: number;
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <svg
        class={`badge-fallback ${unlocked ? 'is-unlocked' : 'is-locked'}`}
        viewBox="0 0 48 48"
        width={size}
        height={size}
        aria-hidden="true"
      >
        <circle
          cx="24"
          cy="24"
          r="20"
          fill={unlocked ? 'var(--accent, #d29e3c)' : 'rgba(128,128,128,0.18)'}
          stroke="currentColor"
          stroke-width="2"
        />
        <path
          d="M24 12l3.4 7 7.6 1.1-5.5 5.3 1.3 7.6L24 29.4 17.2 33l1.3-7.6-5.5-5.3 7.6-1.1z"
          fill={unlocked ? '#1a1208' : 'currentColor'}
          opacity={unlocked ? '0.92' : '0.45'}
        />
      </svg>
    );
  }

  return (
    <img
      class={`badge-img ${unlocked ? 'is-unlocked' : 'is-locked'}`}
      src={badgeImageUrl(id)}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
    />
  );
};

export const AchievementsGrid = ({ unlocked }: { unlocked: UnlockedAchievements }) => {
  const count = ACHIEVEMENTS.filter((a) => unlocked[a.id] !== undefined).length;
  return (
    <section class="achievements-section" aria-label="Traguardi del Codex">
      <div class="achievements-head">
        <h3 class="section-title">Traguardi</h3>
        <span class="achievements-counter" data-testid="achievements-count">
          {count}/{ACHIEVEMENTS.length} sbloccati
        </span>
      </div>
      <div class="achievements-grid">
        {ACHIEVEMENTS.map((item: AchievementDef) => {
          const ts = unlocked[item.id];
          const isUnlocked = ts !== undefined;
          return (
            <article
              key={item.id}
              class={`achievement-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`}
              data-achievement-id={item.id}
              data-unlocked={isUnlocked ? 'true' : 'false'}
            >
              <div class="achievement-icon-wrap">
                <BadgeIcon id={item.id} unlocked={isUnlocked} size={42} />
              </div>
              <div class="achievement-copy">
                <p class="achievement-title">{item.title}</p>
                <p class="achievement-desc">{item.description}</p>
                {isUnlocked ? (
                  <span class="achievement-date">
                    Sbloccato il {new Date(ts).toLocaleDateString('it-IT')}
                  </span>
                ) : (
                  <span class="achievement-locked-label">Bloccato</span>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export const AchievementToast = ({ id, onDismiss }: { id: AchievementId; onDismiss: () => void }) => {
  const def = ACHIEVEMENT_MAP[id];
  return (
    <div
      class="achievement-toast"
      role="status"
      aria-live="polite"
      data-testid="achievement-toast"
      onClick={onDismiss}
    >
      <BadgeIcon id={id} unlocked={true} size={38} />
      <div class="achievement-toast-body">
        <span class="achievement-toast-kicker">Traguardo sbloccato!</span>
        <strong class="achievement-toast-title">{def.title}</strong>
        <span class="achievement-toast-desc">{def.description}</span>
      </div>
    </div>
  );
};

export const ProfileIcon = ({ size = 18 }: { size?: number }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style="vertical-align:middle">
        <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M4 20c1.6-4 5-6 8-6s6.4 2 8 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    );
  }
  return (
    <img
      src="/icons/profilo.svg"
      alt=""
      width={size}
      height={size}
      style="vertical-align:middle"
      onError={() => setFailed(true)}
    />
  );
};
