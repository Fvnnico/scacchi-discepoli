export const MAX_NAME_LENGTH = 20;

/** Ripulisce un nome scritto da un utente: niente caratteri di controllo o invisibili, spazi compressi, lunghezza massima. */
export const cleanName = (input: unknown): string => {
  if (typeof input !== 'string') return '';
  const text = input
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...text].slice(0, MAX_NAME_LENGTH).join('').trim();
};

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
