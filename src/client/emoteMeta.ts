import type { EmoteId } from '../shared/emotes.ts';

/** Etichetta ed emoji di scorta per ciascuna reazione, finché le icone SVG non sono pronte. */
export const EMOTE_META: Record<EmoteId, { label: string; emoji: string }> = {
  scacco: { label: 'Scacco!', emoji: '♟️' },
  furbata: { label: 'Che furbata!', emoji: '😏' },
  gg: { label: 'GG', emoji: '🤝' },
  purga: { label: 'Purga Purga!', emoji: '🔥' },
  ops: { label: 'Ops!', emoji: '😅' },
  pensa: { label: 'Sto pensando…', emoji: '🤔' },
  ridere: { label: 'Ahahah!', emoji: '😂' },
  rabbia: { label: 'Che rabbia!', emoji: '😠' },
};

export const emoteIconUrl = (id: EmoteId): string => `/emotes/${id}.svg`;
