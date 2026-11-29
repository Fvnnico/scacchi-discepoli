import { useEffect, useRef, useState } from 'preact/hooks';
import {
  applyVisualTheme,
  currentVisualTheme,
  THEME_CHANGE_EVENT,
  VISUAL_THEMES,
  type VisualThemeId,
} from './visualThemes.ts';

export const ThemePicker = () => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<VisualThemeId>(() => currentVisualTheme());
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onTheme = (event: Event) => {
      const detail = (event as CustomEvent<VisualThemeId>).detail;
      if (detail) setActive(detail);
    };
    window.addEventListener(THEME_CHANGE_EVENT, onTheme);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onTheme);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = VISUAL_THEMES.find((t) => t.id === active) ?? VISUAL_THEMES[0]!;

  const choose = (id: VisualThemeId) => {
    applyVisualTheme(id);
    setActive(id);
    setOpen(false);
  };

  return (
    <div class="theme-picker" ref={root}>
      <button
        type="button"
        class="ghost theme-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Cambia tema (attuale: ${current.name})`}
        onClick={() => setOpen((value) => !value)}
      >
        <span
          class="mini-swatch"
          aria-hidden="true"
          style={{
            '--sw-light': current.swatch.light,
            '--sw-dark': current.swatch.dark,
            '--sw-accent': current.swatch.accent,
          } as Record<string, string>}
        />
        <span class="theme-trigger-label">Tema</span>
      </button>

      {open ? (
        <div class="card theme-popover" role="dialog" aria-label="Scegli un tema">
          <div class="theme-popover-head">
            <span class="theme-popover-title">Temi</span>
            <span class="hint">{current.name}</span>
          </div>
          <div class="theme-grid">
            {VISUAL_THEMES.map((theme) => {
              const selected = theme.id === active;
              return (
                <button
                  key={theme.id}
                  type="button"
                  class={`theme-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => choose(theme.id)}
                >
                  <span
                    class="theme-preview"
                    aria-hidden="true"
                    style={{
                      '--sw-bg': theme.swatch.bg,
                      '--sw-light': theme.swatch.light,
                      '--sw-dark': theme.swatch.dark,
                      '--sw-accent': theme.swatch.accent,
                    } as Record<string, string>}
                  >
                    <span class="theme-preview-board" />
                    <span class="theme-preview-dot" />
                  </span>
                  <span class="theme-option-text">
                    <span class="theme-option-name">{theme.name}</span>
                    <span class="theme-option-tag">{theme.tagline}</span>
                  </span>
                  {selected ? <span class="theme-check" aria-hidden="true">✓</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
};
