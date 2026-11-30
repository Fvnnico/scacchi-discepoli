import { useEffect, useState } from 'preact/hooks';
import { onAchievementsUnlocked, type AchievementDef } from './achievements.ts';
import { getReducedMotion } from './storage.ts';

export const AchievementToastHost = () => {
  const [queue, setQueue] = useState<AchievementDef[]>([]);

  useEffect(() => {
    return onAchievementsUnlocked((items) => {
      setQueue((prev) => [...prev, ...items]);
    });
  }, []);

  useEffect(() => {
    if (queue.length === 0) return;
    const ms = getReducedMotion() ? 2200 : 3800;
    const t = window.setTimeout(() => setQueue((prev) => prev.slice(1)), ms);
    return () => window.clearTimeout(t);
  }, [queue]);

  const current = queue[0];
  if (!current) return null;

  return (
    <div class="achievement-toast" role="status" aria-live="polite" data-testid="achievement-toast">
      <img src={current.badgeUrl} alt="" width="44" height="44" />
      <div>
        <span class="achievement-toast-kicker">Traguardo sbloccato!</span>
        <strong class="achievement-toast-title">{current.title}</strong>
        <p class="achievement-toast-desc">{current.description}</p>
      </div>
    </div>
  );
};
