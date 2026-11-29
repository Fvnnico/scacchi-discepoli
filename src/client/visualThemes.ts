import { getVisualTheme, saveVisualTheme } from './storage.ts';

export type VisualThemeId =
  | 'locanda'
  | 'impero'
  | 'cgi-neon'
  | 'smeraldo'
  | 'trullo'
  | 'sakura'
  | 'pergamena'
  | 'ossidiana';

export interface VisualThemeMeta {
  id: VisualThemeId;
  name: string;
  tagline: string;
  swatch: {
    bg: string;
    light: string;
    dark: string;
    accent: string;
  };
}

export const DEFAULT_VISUAL_THEME: VisualThemeId = 'locanda';

export const VISUAL_THEMES: readonly VisualThemeMeta[] = [
  {
    id: 'locanda',
    name: 'Locanda',
    tagline: 'Noce scuro, crema e ottone',
    swatch: { bg: '#2e2015', light: '#ece0c8', dark: '#4a3423', accent: '#d29e3c' },
  },
  {
    id: 'impero',
    name: "Impero d'Oro",
    tagline: 'Blu notte, marmo e oro reale',
    swatch: { bg: '#101728', light: '#efe6d4', dark: '#2c3e5e', accent: '#e5b94c' },
  },
  {
    id: 'cgi-neon',
    name: 'CGI Neon',
    tagline: 'Ossidiana, scarlatto e ciano',
    swatch: { bg: '#0d0e14', light: '#d8dfe8', dark: '#252b37', accent: '#38bdf8' },
  },
  {
    id: 'smeraldo',
    name: 'Smeraldo',
    tagline: 'Pino scuro, avorio da torneo',
    swatch: { bg: '#102119', light: '#eeeed2', dark: '#4e7a51', accent: '#e0a93a' },
  },
  {
    id: 'trullo',
    name: 'Trullo di Puglia',
    tagline: 'Pietra calcarea e terracotta',
    swatch: { bg: '#1d2436', light: '#f1e7d7', dark: '#9c563b', accent: '#e08b4f' },
  },
  {
    id: 'sakura',
    name: 'Notte di Sakura',
    tagline: 'Indaco, washi e ciliegio',
    swatch: { bg: '#171124', light: '#f3e3ea', dark: '#4f3354', accent: '#e879a8' },
  },
  {
    id: 'pergamena',
    name: 'Pergamena Antica',
    tagline: 'Chiaro · carta e ceralacca',
    swatch: { bg: '#e6d9be', light: '#f5ead3', dark: '#9b6e43', accent: '#9e2a2b' },
  },
  {
    id: 'ossidiana',
    name: 'Abisso Ossidiana',
    tagline: 'Carbone, ametista e turchese',
    swatch: { bg: '#0b0c10', light: '#cfd6e0', dark: '#2a303c', accent: '#2dd4bf' },
  },
];

export const THEME_CHANGE_EVENT = 'sdd-visual-theme-change';

const isVisualThemeId = (value: string | null): value is VisualThemeId =>
  value !== null && VISUAL_THEMES.some((theme) => theme.id === value);

export const currentVisualTheme = (): VisualThemeId => {
  const fromDom = typeof document !== 'undefined' ? document.documentElement.dataset.theme ?? null : null;
  if (isVisualThemeId(fromDom)) return fromDom;
  const saved = getVisualTheme();
  return isVisualThemeId(saved) ? saved : DEFAULT_VISUAL_THEME;
};

export const applyVisualTheme = (id: VisualThemeId): void => {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = id;
  }
  saveVisualTheme(id);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: id }));
  }
};

export const initVisualTheme = (): VisualThemeId => {
  const saved = getVisualTheme();
  const resolved = isVisualThemeId(saved) ? saved : DEFAULT_VISUAL_THEME;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
  }
  return resolved;
};
