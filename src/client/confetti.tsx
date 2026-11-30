const COLORS = ['--brass', '--red', '--ok', '--cream'];

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Coriandoli a fine partita; con riduzione del movimento mostra solo un flash statico. */
export const Confetti = () => {
  if (reducedMotion()) {
    return <div class="victory-flash" aria-hidden="true" />;
  }
  const pieces = Array.from({ length: 24 }, (_, i) => i);
  return (
    <div class="confetti-layer" aria-hidden="true">
      {pieces.map((i) => {
        const left = Math.round(Math.random() * 100);
        const delay = (Math.random() * 0.4).toFixed(2);
        const duration = (1.4 + Math.random() * 0.9).toFixed(2);
        const color = `var(${COLORS[i % COLORS.length]})`;
        const style = {
          left: `${left}%`,
          '--delay': `${delay}s`,
          '--duration': `${duration}s`,
          '--color': color,
        } as unknown as string;
        return <span key={i} class="confetti-piece" style={style} />;
      })}
    </div>
  );
};
