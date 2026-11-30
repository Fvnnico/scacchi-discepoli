/** Le 8 reazioni rapide disponibili in partita. I nomi combaciano con le icone in /emotes/*.svg. */
export type EmoteId = 'scacco' | 'furbata' | 'gg' | 'purga' | 'ops' | 'pensa' | 'ridere' | 'rabbia';

export const EMOTE_IDS: readonly EmoteId[] = ['scacco', 'furbata', 'gg', 'purga', 'ops', 'pensa', 'ridere', 'rabbia'];

export const isEmoteId = (value: unknown): value is EmoteId =>
  typeof value === 'string' && (EMOTE_IDS as readonly string[]).includes(value);

/** Una reazione ogni tanto: il server la applica per connessione, qui condiviso per riuso nei test del client. */
export const EMOTE_COOLDOWN_MS = 3_000;
