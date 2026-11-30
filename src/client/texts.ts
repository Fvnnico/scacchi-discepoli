import type { AbilityId } from '../shared/discepoli-types.ts';
import type { GameView } from '../shared/protocol.ts';
import type { Color } from '../shared/variant.ts';

/** Nome "da copertina" di ciascuna abilità, per schede e homepage (il testo di regola resta in shared/abilities/*.ts). */
export const NOME_ABILITA: Record<AbilityId, string> = {
  'purga-purga': 'Purga Purga',
  'fuori-dai-piedi': 'Fuori dai piedi',
  'al-patibolo': 'Al Patibolo',
  'governo-fantoccio': 'Governo fantoccio',
  ronin: 'Ronin',
  rivolta: 'Rivolta',
  'comunicato-in-maiuscolo': 'Comunicato in maiuscolo',
  'manda-la-mappa': 'Manda la mappa',
  'ban-evasion': 'Ban evasion',
  'colpo-di-stato': 'Colpo di stato',
  'raggio-di-pippo': 'Raggio di Pippo',
  cannonata: 'Cannonata',
  degradazione: 'Degradazione',
  'cambio-di-colore': 'Cambio di colore',
  'elezioni-anticipate': 'Elezioni anticipate',
  'alt-account': 'Alt account',
  'ricomincia-da-capo': 'Ricomincia da capo',
  linciaggio: 'Linciaggio',
  'fuori-dai-piedi-eco': 'Fuori dai piedi (Eco)',
  'manda-la-mappa-eco': 'Manda la mappa (Eco)',
  'al-patibolo-eco': 'Al Patibolo (Eco)',
  'comunicato-in-maiuscolo-eco': 'Comunicato in maiuscolo (Eco)',
  'governo-fantoccio-eco': 'Governo fantoccio (Eco)',
  'ban-evasion-eco': 'Ban evasion (Eco)',
  'ronin-eco': 'Ronin (Eco)',
  'rivolta-eco': 'Rivolta (Eco)',
};

export const ERRORI: Record<string, string> = {
  partita_non_attiva: 'La partita non è in corso.',
  non_e_il_tuo_turno: 'Non è il tuo turno.',
  mossa_illegale: 'Questa mossa non si può fare.',
  partita_finita: 'La partita è finita.',
  nessuna_proposta: 'Non c’è nessuna proposta da accettare.',
  annullamento_non_possibile: 'Adesso non puoi annullare la mossa.',
  avversario_presente: 'Il tuo avversario è ancora qui.',
  troppo_presto: 'Devi aspettare un altro po’.',
  nome_non_valido: 'Scrivi un nome per entrare.',
  posti_pieni: 'I due posti sono già occupati.',
  non_in_partita: 'Non stai giocando questa partita.',
  gia_in_partita: 'Sei già in partita.',
  messaggio_non_valido: 'Messaggio non valido.',
  rivincita_non_disponibile: 'La rivincita non è più disponibile.',
  troppi_messaggi: 'Troppi messaggi in poco tempo.',
  connessione: 'Connessione persa. Riprovo…',
  partita_inesistente: 'Questa partita non esiste (o è scaduta).',
  troppe_partite: 'Hai creato troppe partite. Riprova più tardi.',
  richiesta_non_valida: 'Richiesta non valida. Controlla i dati e riprova.',
  creazione_fallita: 'Non riesco a creare la partita. Riprova.',
  bozza_non_attiva: 'La bozza delle abilità non è attiva.',
  abilita_non_disponibile: 'Questa abilità non è disponibile.',
  abilita_illegale: 'Non puoi usare questa abilità su quel bersaglio.',
  emote_troppo_presto: 'Aspetta un momento prima di un’altra reazione.',
};

export const MOTIVI: Record<string, string> = {
  checkmate: 'scacco matto',
  stalemate: 'stallo',
  insufficient: 'materiale insufficiente',
  repetition: 'triplice ripetizione',
  fifty: 'regola delle 50 mosse',
  timeout: 'tempo scaduto',
  timeout_insufficient: 'tempo scaduto con materiale insufficiente',
  resign: 'abbandono',
  agreed: 'patta concordata',
  abandoned: 'avversario disconnesso',
};

export const nomeColore = (color: Color): string => (color === 'white' ? 'Bianco' : 'Nero');

/** Nome italiano del ruolo scacchistico, per la presentazione dei personaggi. */
export const NOME_RUOLO: Record<string, string> = {
  king: 'Re',
  queen: 'Donna',
  rook: 'Torre',
  bishop: 'Alfiere',
  knight: 'Cavallo',
  pawn: 'Pedone',
};

export const formatClock = (ms: number): string => {
  const clamped = Math.max(0, ms);
  const minutes = Math.floor(clamped / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  if (minutes >= 1) return `${minutes}:${String(seconds).padStart(2, '0')}`;
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${seconds},${tenths}`;
};

export const tempoLabel = (view: GameView): string =>
  view.tc.initialMs === null ? 'Senza tempo' : `${view.tc.initialMs / 60_000}+${view.tc.incrementMs / 1000}`;

export const risultato = (view: GameView): { titolo: string; dettaglio: string } | null => {
  if (!view.result) return null;
  if (view.result.winner === null && view.result.reason === 'abandoned') {
    return { titolo: 'Stanza chiusa', dettaglio: 'tutti i giocatori si sono disconnessi' };
  }
  const motivo = MOTIVI[view.result.reason] ?? view.result.reason;
  if (view.result.winner === null) return { titolo: 'Patta', dettaglio: `per ${motivo}` };
  const nome = view.seats[view.result.winner]?.name ?? nomeColore(view.result.winner);
  const vinciTu = view.you === view.result.winner;
  return { titolo: `${nome} vince`, dettaglio: `per ${motivo}${vinciTu ? ' — bravo!' : ''}` };
};
