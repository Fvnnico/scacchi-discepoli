import type { EmoteId } from '../shared/emotes.ts';

/** Etichetta italiana per ciascuna reazione rapida; le icone SVG sono in /emotes/<id>.svg. */
export const EMOTE_META: Record<EmoteId, { label: string }> = {
  scacco: { label: 'Scacco!' },
  furbata: { label: 'Che furbata!' },
  gg: { label: 'GG' },
  purga: { label: 'Purga Purga!' },
  ops: { label: 'Ops!' },
  pensa: { label: 'Sto pensando…' },
  ridere: { label: 'Ahahah!' },
  rabbia: { label: 'Che rabbia!' },
};

export const emoteIconUrl = (id: EmoteId): string => `/emotes/${id}.svg`;
