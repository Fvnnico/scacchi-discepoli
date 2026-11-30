import { chaosInfo } from '../shared/caos.ts';
import type { Role } from 'chessops/types';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { banEvasionPaths } from '../shared/abilities/ban-evasion.ts';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { decodeAction, isEcoAbility, MAX_DRAWS_PER_PLAYER, type AbilityId, type AbilityPayload, type BaseAbilityId } from '../shared/discepoli-types.ts';
import { EMOTE_COOLDOWN_MS, type EmoteId } from '../shared/emotes.ts';
import { makePgn } from '../shared/pgn.ts';
import type { DraftView, GameView } from '../shared/protocol.ts';
import type { Theme } from '../shared/themes.ts';
import { getTheme } from '../shared/themes.ts';
import type { Color, Played, Position } from '../shared/variant.ts';
import { opposite, replay } from '../shared/variant.ts';
import { getVariant, VARIANTS } from '../shared/variants.ts';
import { evaluateGameAchievements, unlockAchievements } from './achievements.ts';
import { gameUrl, navigate } from './app.tsx';
import { AudioControl } from './audioControl.tsx';
import { Board, type BoardTargeting, type Premove } from './board.tsx';
import { BOT_LEVELS } from './bot/levels.ts';
import { bot } from './bot/manager.ts';
import { AbilityCallout, type CalloutData } from './callouts.tsx';
import { CodexButton } from './codex.tsx';
import { Confetti } from './confetti.tsx';
import { EMOTE_META } from './emoteMeta.ts';
import { EmoteIcon, EmotePicker } from './emotes.tsx';
import { capturedTrophies, materialValue, pieceIconUrl, ROLE_DISPLAY_ORDER } from './material.ts';
import { GameSocket, type ConnectionStatus } from './net.ts';
import { characterArtUrl, computeIdentities, pieceArtUrl, squaresChanged } from './pieceIdentity.ts';
import { recordGameOutcome } from './profile.ts';
import { RecapPanel } from './recap.tsx';
import { downloadShareCard } from './shareCard.ts';
import { EMOTE_POP, SoundPlayer } from './sound.ts';
import {
  getBotConfig,
  getEmotesMuted,
  getName,
  getReducedMotion,
  getToken,
  saveEmotesMuted,
  saveName,
  saveToken,
} from './storage.ts';
import { SpectatorVoteBar } from './spectatorVote.tsx';
import { ERRORI, formatClock, NOME_ABILITA, NOME_RUOLO, nomeColore, risultato, tempoLabel } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

/** Forma del bersaglio richiesto da ciascuna abilità, solo per decidere quale selettore mostrare nel pannello. */
const ABILITY_PAYLOAD_KIND: Record<
  AbilityId,
  'none' | 'file' | 'square' | 'squares' | 'banEvasion' | 'squarePair' | 'roleAndSquare'
> = {
  rivolta: 'squares',
  'comunicato-in-maiuscolo': 'none',
  'fuori-dai-piedi': 'none',
  'purga-purga': 'file',
  'al-patibolo': 'square',
  'governo-fantoccio': 'squarePair',
  ronin: 'roleAndSquare',
  'manda-la-mappa': 'square',
  'ban-evasion': 'banEvasion',
  'colpo-di-stato': 'square',
  'raggio-di-pippo': 'none',
  cannonata: 'square',
  degradazione: 'square',
  'cambio-di-colore': 'squarePair',
  'elezioni-anticipate': 'square',
  'alt-account': 'squarePair',
  'ricomincia-da-capo': 'squarePair',
  linciaggio: 'squarePair',
  'fuori-dai-piedi-eco': 'none',
  'manda-la-mappa-eco': 'squarePair',
  'al-patibolo-eco': 'square',
  'comunicato-in-maiuscolo-eco': 'none',
  'governo-fantoccio-eco': 'squarePair',
  'ban-evasion-eco': 'banEvasion',
  'ronin-eco': 'square',
  'rivolta-eco': 'square',
};

const ALL_ABILITY_IDS = (Object.keys(ABILITIES) as AbilityId[]).filter((id): id is BaseAbilityId => !isEcoAbility(id));
const DRAFT_PICK_MS = 30_000;

const nomeAbilita = (id: AbilityId, color: Color): string => {
  const modulo = ABILITIES[id];
  const personaggio = CHARACTERS[modulo.characterId];
  const nome = personaggio?.nameByColor?.[color] ?? personaggio?.name ?? modulo.characterId;
  return `${nome} — ${modulo.text}`;
};

const PROMOZIONI: Array<{ role: string; lettera: string; nome: string }> = [
  { role: 'queen', lettera: 'q', nome: 'Donna' },
  { role: 'rook', lettera: 'r', nome: 'Torre' },
  { role: 'bishop', lettera: 'b', nome: 'Alfiere' },
  { role: 'knight', lettera: 'n', nome: 'Cavallo' },
];

const scelta = <T,>(lista: readonly T[]): T | undefined => lista[Math.floor(Math.random() * lista.length)];

const PUO_CONDIVIDERE = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

const copiaTesto = async (testo: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(testo);
    return true;
  } catch {
    return false;
  }
};

interface RigheProps {
  view: GameView;
  color: Color;
  cloccando: number | null;
  attivo: boolean;
  sotto: boolean;
  theme: Theme;
  trofei: Role[];
  vantaggio: number | null;
  /** Vero se questo è il bot e sta calcolando la mossa. */
  pensa?: boolean;
}

const PlayerRow = ({ view, color, cloccando, attivo, sotto, theme, trofei, vantaggio, pensa }: RigheProps) => {
  const seat = view.seats[color];
  const abilita = view.extra?.abilities[color];
  const mostraCarteCoperte = view.status === 'playing' && abilita && view.you !== color;
  const trofeiOrdinati = [...trofei].sort(
    (a, b) => ROLE_DISPLAY_ORDER.indexOf(a) - ROLE_DISPLAY_ORDER.indexOf(b),
  );
  return (
    <div class={`player ${attivo ? 'is-active' : ''}`}>
      <div class="player-who">
        <span class={`dot ${color}`} />
        <span class="player-name">{seat?.name ?? nomeColore(color)}</span>
        {seat && !seat.connected ? <span class="away">non connesso</span> : null}
        {pensa ? (
          <span class="bot-thinking" role="status" data-testid="bot-thinking">
            Il bot sta pensando…
          </span>
        ) : null}
        {mostraCarteCoperte ? (
          <span
            class="hand-meta"
            title={`${abilita.handCount} carte in mano · ${abilita.drawsUsed}/${MAX_DRAWS_PER_PLAYER} pescate`}
          >
            <span class="card-backs" aria-hidden="true">
              {Array.from({ length: Math.min(abilita.handCount, 8) }).map((_, idx) => (
                <span class={`mini-back is-${color}`} key={idx} />
              ))}
            </span>
            <span>
              {abilita.handCount} {abilita.handCount === 1 ? 'carta' : 'carte'} · {abilita.drawsUsed}/{MAX_DRAWS_PER_PLAYER}
            </span>
          </span>
        ) : null}
      </div>
      {cloccando === null ? null : (
        <div class={`clock ${attivo ? 'is-running' : ''} ${cloccando < 20_000 ? 'is-low' : ''}`}>
          {formatClock(cloccando)}
        </div>
      )}
      {trofeiOrdinati.length > 0 || vantaggio !== null ? (
        <div class="player-trophies" aria-label={`Pezzi catturati da ${seat?.name ?? nomeColore(color)}`}>
          {trofeiOrdinati.map((role, idx) => (
            <img
              key={idx}
              class="trophy-icon"
              src={pieceIconUrl(theme, opposite(color), role)}
              alt={NOME_RUOLO[role] ?? role}
            />
          ))}
          {vantaggio !== null ? <span class="advantage-pill">+{vantaggio}</span> : null}
        </div>
      ) : null}
    </div>
  );
};

interface DraftScreenProps {
  view: GameView;
  draft: DraftView;
  io: Color | null;
  tick: number;
  receivedAt: number;
  connected: boolean;
  onPick: (id: AbilityId) => void;
}

const DraftScreen = ({ view, draft, io, tick, receivedAt, connected, onPick }: DraftScreenProps) => {
  const mioTurno = io !== null && draft.turn === io && connected;
  const secondoPickConsecutivo = mioTurno && (draft.index === 2 || draft.index === 4);
  const nomeDiTurno = view.seats[draft.turn]?.name ?? nomeColore(draft.turn);
  // Il tempo residuo arriva dal server (msLeft) e si conta dall'istante di ricezione: nessuna dipendenza dall'orologio del client.
  const rimastiMs =
    draft.deadline === null
      ? DRAFT_PICK_MS
      : Math.max(0, draft.msLeft !== undefined && draft.msLeft !== null ? receivedAt + draft.msLeft - tick : draft.deadline - tick);
  const secondi = Math.min(Math.round(DRAFT_PICK_MS / 1000), Math.ceil(rimastiMs / 1000));
  const percent = Math.max(0, Math.min(100, (rimastiMs / DRAFT_PICK_MS) * 100));
  const coloreAvversario: Color = io ? opposite(io) : 'black';
  const coloreMio: Color = io ?? 'white';

  const ownerOf = (aid: AbilityId): Color | null => {
    if (draft.chosen.white.includes(aid)) return 'white';
    if (draft.chosen.black.includes(aid)) return 'black';
    return null;
  };

  return (
    <section class="draft-screen" aria-label="Bozza delle abilità">
      <div class={`card draft-banner ${mioTurno ? 'is-mine' : ''}`}>
        <div class="draft-banner-top">
          <div>
            <p class="draft-title">
              {mioTurno
                ? secondoPickConsecutivo
                  ? 'Tocca ancora a te: scegli 1 altra carta'
                  : 'Tocca a te: scegli 1 carta'
                : io !== null
                  ? `${nomeDiTurno} sta scegliendo…`
                  : `Bozza in corso — tocca a ${nomeDiTurno}`}
            </p>
            <p class="hint">
              {draft.mode === 'pozzo'
                ? 'Il Pozzo: scegli 1 delle 3 carte offerte (ordine 1-2-2-1). Le 2 scartate restano visibili.'
                : 'Scegli 3 abilità prima di iniziare (ordine 1-2-2-1). Se il tempo scade, ne viene pescata una a caso.'}
            </p>
          </div>
          <div class={`draft-clock ${secondi <= 10 ? 'is-low' : ''} ${secondi <= 5 ? 'is-urgent' : ''}`}>
            {secondi}s
          </div>
        </div>
        <div class="draft-timer-track" aria-hidden="true">
          <div
            class={`draft-timer-fill ${secondi <= 10 ? 'is-low' : ''}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <div class="draft-steps" aria-label="Ordine delle scelte">
          {draft.order.map((color, idx) => {
            const done = idx < draft.index;
            const current = idx === draft.index;
            return (
              <span
                key={idx}
                class={`draft-step is-${color} ${done ? 'is-done' : ''} ${current ? 'is-current' : ''}`}
                title={`${idx + 1}. ${view.seats[color]?.name ?? nomeColore(color)}`}
              >
                {color === 'white' ? 'B' : 'N'}
              </span>
            );
          })}
        </div>
      </div>

      <div class="draft-grid">
        {(draft.mode === 'pozzo' ? draft.available : ALL_ABILITY_IDS).map((aid) => {
          const modulo = ABILITIES[aid];
          const personaggio = CHARACTERS[modulo.characterId];
          const proprietario = ownerOf(aid);
          const disponibile = draft.available.includes(aid);
          const coloreArte: Color = proprietario ?? io ?? 'white';
          const nomePersonaggio =
            personaggio?.nameByColor?.[coloreArte] ?? personaggio?.name ?? modulo.characterId;
          const cliccabile = disponibile && mioTurno;
          const badge =
            proprietario === null
              ? null
              : proprietario === io
                ? 'Tua'
                : `Di ${view.seats[proprietario]?.name ?? nomeColore(proprietario)}`;
          return (
            <article
              key={aid}
              class={`card draft-card ${proprietario && !cliccabile ? `is-taken is-${proprietario}` : cliccabile ? 'is-pickable' : 'is-waiting'}`}
            >
              {badge ? <span class={`draft-badge is-${proprietario}`}>{badge}</span> : null}
              {personaggio ? (
                <div class="ability-card-portrait">
                  <img src={characterArtUrl(coloreArte, personaggio.role, personaggio.pair)} alt={nomePersonaggio} />
                </div>
              ) : null}
              <p class="ability-card-name">{nomePersonaggio}</p>
              <p class="ability-card-desc">
                <b>{NOME_ABILITA[aid]}:</b> {modulo.text}
              </p>
              <button
                type="button"
                class="use-btn"
                disabled={!cliccabile}
                onClick={() => onPick(aid)}
              >
                {cliccabile ? 'Scegli' : proprietario ? badge : 'In attesa…'}
              </button>
            </article>
          );
        })}
      </div>

      {draft.mode === 'pozzo' && draft.discarded && draft.discarded.length > 0 ? (
        <div class="card draft-pick-group">
          <span class="label">Scartate dal Pozzo ({draft.discarded.length})</span>
          <div class="draft-slots">
            {draft.discarded.map((aid, idx) => (
              <span key={`${aid}-${idx}`} class="draft-slot is-discarded">
                {NOME_ABILITA[aid]}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div class="draft-picks">
        <div class="card draft-pick-group">
          <span class="label">
            {io ? `Le tue scelte (${draft.chosen[coloreMio].length}/3)` : `Bianco (${draft.chosen.white.length}/3)`}
          </span>
          <div class="draft-slots">
            {[0, 1, 2].map((slot) => {
              const chosenId = draft.chosen[coloreMio][slot];
              return (
                <span key={slot} class={`draft-slot ${chosenId ? 'is-filled' : ''}`}>
                  {chosenId ? NOME_ABILITA[chosenId] : '—'}
                </span>
              );
            })}
          </div>
        </div>
        <div class="card draft-pick-group">
          <span class="label">
            {io
              ? `Scelte di ${view.seats[coloreAvversario]?.name ?? nomeColore(coloreAvversario)} (${draft.chosen[coloreAvversario].length}/3)`
              : `Nero (${draft.chosen.black.length}/3)`}
          </span>
          <div class="draft-slots">
            {[0, 1, 2].map((slot) => {
              const chosenId = draft.chosen[coloreAvversario][slot];
              return (
                <span key={slot} class={`draft-slot ${chosenId ? 'is-filled' : ''}`}>
                  {chosenId ? NOME_ABILITA[chosenId] : '—'}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export const GamePage = ({ id }: { id: string }) => {
  const [view, setView] = useState<GameView | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [gone, setGone] = useState(false);
  const [receivedAt, setReceivedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(() => Date.now());
  const [flipped, setFlipped] = useState(false);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(getName());
  const [copied, setCopied] = useState(false);
  const [evento, setEvento] = useState<string | null>(null);
  const [abilityId, setAbilityId] = useState<AbilityId | null>(null);
  const [abilityFirst, setAbilityFirst] = useState<string | null>(null);
  const [abilityRole, setAbilityRole] = useState<string | null>(null);
  const [abilitySquares, setAbilitySquares] = useState<string[]>([]);
  const [banOrigin, setBanOrigin] = useState<string | null>(null);
  const [banMid, setBanMid] = useState<string | null>(null);
  const [cardFly, setCardFly] = useState<{ aid: AbilityId; color: Color } | null>(null);
  const [callout, setCallout] = useState<CalloutData | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => getReducedMotion());
  const [emotesMuted, setEmotesMuted] = useState(() => getEmotesMuted());
  const [incomingEmote, setIncomingEmote] = useState<{ id: EmoteId; from: Color | 'spectator'; at: number } | null>(null);
  const [myEmote, setMyEmote] = useState<{ id: EmoteId; at: number } | null>(null);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [premove, setPremove] = useState<Premove | null>(null);
  const [cancelPremoveToken, setCancelPremoveToken] = useState(0);
  const [botPensa, setBotPensa] = useState(bot.isThinking());
  const [confermaAbbandono, setConfermaAbbandono] = useState(false);
  const socket = useRef<GameSocket | null>(null);
  const sound = useRef(new SoundPlayer());
  const seenMoves = useRef<number | null>(null);
  const seenDraws = useRef<number | null>(null);
  const listeMosse = useRef<HTMLOListElement>(null);
  const emotesMutedRef = useRef(emotesMuted);
  useEffect(() => {
    emotesMutedRef.current = emotesMuted;
  }, [emotesMuted]);

  // la conferma inline di abbandono si richiude da sola se non la tocchi per qualche secondo
  useEffect(() => {
    if (!confermaAbbandono) return;
    const timer = window.setTimeout(() => setConfermaAbbandono(false), 5_000);
    return () => window.clearTimeout(timer);
  }, [confermaAbbandono]);

  // Partita contro il bot: il bot è un secondo giocatore gestito nel browser (Web Worker con Stockfish).
  const contro_bot = getBotConfig(id) !== null;
  useEffect(() => {
    if (getBotConfig(id)) bot.ensure(id);
    else if (bot.currentGame() !== null && bot.currentGame() !== id && !bot.isHandingOffTo(id)) bot.stop();
    return bot.subscribe(setBotPensa);
  }, [id]);

  useEffect(() => {
    seenMoves.current = null;
    seenDraws.current = null;
    setReviewIndex(null);
    setPremove(null);
    const connection = new GameSocket(id, getToken(id), {
      onState: (next) => {
        setView(next);
        setReceivedAt(Date.now());
      },
      onJoined: (token) => {
        saveToken(id, token);
        sound.current.unlock();
      },
      onMoveTo: (nextId, token) => {
        saveToken(nextId, token);
        if (getBotConfig(id)) bot.handoff(id, nextId);
        navigate(`/partita/${nextId}`);
      },
      onError: (code) => setError(ERRORI[code] ?? 'Qualcosa non ha funzionato.'),
      onStatus: setStatus,
      onGone: () => setGone(true),
      onEmote: (from, emoteId) => {
        if (emotesMutedRef.current) return;
        sound.current.play(EMOTE_POP);
        setIncomingEmote({ id: emoteId, from, at: Date.now() });
      },
    });
    socket.current = connection;
    connection.connect();
    return () => {
      connection.close();
      socket.current = null;
    };
  }, [id]);

  const theme: Theme = getTheme(view?.theme ?? 'classico');
  const gioco = useMemo(() => {
    if (!view) return null;
    const variant = getVariant(view.variant);
    if (!variant) return null;
    const extra = view.extra;
    const replayed = replay(variant, view.moves, (initial) => {
      const seeded = initial.withLenientHands ? initial.withLenientHands() : initial;
      if (!extra || !seeded.withChosenAbilities) return seeded;
      const withWhite = seeded.withChosenAbilities('white', extra.abilities.white.chosen);
      return withWhite.withChosenAbilities ? withWhite.withChosenAbilities('black', extra.abilities.black.chosen) : withWhite;
    });
    if (!replayed) return null;
    if (extra && replayed.position.withAuthoritativeHands) {
      const synced = replayed.position.withAuthoritativeHands({
        white: extra.abilities.white,
        black: extra.abilities.black,
      });
      return {
        ...replayed,
        position: synced,
        positions: [...replayed.positions.slice(0, -1), synced],
      };
    }
    return replayed;
  }, [view]);

  const position: Position | null = gioco?.position ?? null;
  const ultima: Played | null = gioco && gioco.plays.length > 0 ? gioco.plays[gioco.plays.length - 1]! : null;

  const liveIndex = gioco ? gioco.positions.length - 1 : 0;
  const viewIndex = reviewIndex !== null ? Math.max(0, Math.min(reviewIndex, liveIndex)) : liveIndex;
  const reviewing = viewIndex < liveIndex;
  const displayPosition: Position | null = gioco?.positions[viewIndex] ?? null;
  const displayPlay: Played | null = gioco && viewIndex > 0 ? gioco.plays[viewIndex - 1] ?? null : null;

  const pieceIdentities = useMemo(
    () => (gioco ? computeIdentities(gioco.positions.slice(0, viewIndex + 1).map((p) => p.fen)) : new Map()),
    [gioco, viewIndex],
  );

  const trofei = useMemo(
    () => (gioco ? capturedTrophies(gioco.positions, gioco.plays, viewIndex) : { white: [], black: [] }),
    [gioco, viewIndex],
  );
  const vantaggioMateriale = materialValue(trofei.white) - materialValue(trofei.black);

  const ultimaEtichetta = view ? view.labels?.[view.moves.length - 1] ?? null : null;
  const highlightSquares = useMemo(() => {
    if (!gioco || !ultimaEtichetta || reviewing) return [];
    const count = gioco.positions.length - 1;
    const before = gioco.positions[count - 1]?.fen;
    const after = gioco.positions[count]?.fen;
    if (!before || !after) return [];
    return squaresChanged(before, after);
  }, [gioco, ultimaEtichetta, reviewing]);

  useEffect(() => {
    setAbilityId(null);
    setAbilityFirst(null);
    setAbilityRole(null);
    setAbilitySquares([]);
    setBanOrigin(null);
    setBanMid(null);
  }, [view?.moves.length]);

  useEffect(() => {
    if (!reviewing) return;
    setAbilityId(null);
    setAbilityFirst(null);
    setAbilityRole(null);
    setAbilitySquares([]);
    setBanOrigin(null);
    setBanMid(null);
  }, [reviewing]);

  const io = view?.you ?? null;
  const avversario = io ? opposite(io) : null;
  const orientamento: Color = flipped ? opposite(io ?? 'white') : (io ?? 'white');
  const inCorso = view?.status === 'playing' && position !== null;

  const vaiA = (idx: number) => {
    if (!gioco) return;
    const clamped = Math.max(0, Math.min(idx, liveIndex));
    setReviewIndex(clamped >= liveIndex ? null : clamped);
  };
  const tornaAlVivo = () => setReviewIndex(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (!gioco) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        vaiA((reviewIndex ?? liveIndex) - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        vaiA((reviewIndex ?? liveIndex) + 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        vaiA(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        tornaAlVivo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gioco, reviewIndex, liveIndex]);

  useEffect(() => {
    if (!view || !io || !view.extra) return;
    const myState = view.extra.abilities[io];
    const prev = seenDraws.current;
    seenDraws.current = myState.drawsUsed;
    if (prev !== null && myState.drawsUsed > prev && myState.lastDrawn) {
      const nome = NOME_ABILITA[myState.lastDrawn];
      const piu = myState.drawsUsed - prev > 1 ? ` (+${myState.drawsUsed - prev - 1} carte)` : '';
      // Scacco sulla posizione viva = pescata da scacco; altrimenti è una pescata Caos/bonus.
      const daScacco = gioco?.positions[liveIndex]?.isCheck === true;
      setToast(daScacco ? `Scacco! Hai pescato ${nome}${piu}` : `Bonus Caos! Hai pescato ${nome}${piu}`);
    }
  }, [view?.extra?.abilities.white.drawsUsed, view?.extra?.abilities.black.drawsUsed, io]);

  useEffect(() => {
    if (!view) return;
    const count = view.moves.length;
    const precedente = seenMoves.current;
    seenMoves.current = count;
    if (precedente === null || count <= precedente || !position) return;
    const suoni = theme.sounds;
    if (view.status === 'ended') {
      sound.current.play(view.result?.reason === 'checkmate' ? suoni.checkmate : suoni.end);
      return;
    }
    if (position.isCheck) {
      sound.current.play(suoni.check);
      setToast(scelta(theme.phrases.check) ?? 'Scacco!');
      return;
    }
    const etichetta = view.labels?.[count - 1];
    if (etichetta) {
      const lastAction = decodeAction(view.moves[count - 1]!);
      if (lastAction.kind === 'ability') {
        const actorColor: Color = count % 2 === 1 ? 'white' : 'black';
        sound.current.play(theme.abilitySounds[lastAction.id] ?? suoni.move);
        if (!reducedMotion) {
          setCallout({ id: Date.now(), abilityId: lastAction.id, color: actorColor });
        }
      } else {
        sound.current.play(suoni.move);
      }
      setToast(`⚡ ${etichetta}`);
      return;
    }
    if (ultima?.capture) {
      sound.current.play(suoni.capture);
      return;
    }
    sound.current.play(suoni.move);
  }, [view?.moves.length, view?.status, position, ultima, theme, reducedMotion]);

  useEffect(() => {
    if (!callout) return;
    const timer = window.setTimeout(() => setCallout(null), 1_600);
    return () => window.clearTimeout(timer);
  }, [callout]);

  // Registra esito partita nel profilo locale e sblocca eventuali Traguardi del Codex (idempotente per gameId)
  useEffect(() => {
    if (!view || view.status !== 'ended' || !view.result || !io) return;
    const outcome: 'win' | 'loss' | 'draw' =
      view.result.winner === null ? 'draw' : view.result.winner === io ? 'win' : 'loss';
    const abilitiesPlayed: AbilityId[] = [];
    view.moves.forEach((raw, idx) => {
      const mover: Color = idx % 2 === 0 ? 'white' : 'black';
      if (mover !== io) return;
      const action = decodeAction(raw);
      if (action.kind === 'ability') abilitiesPlayed.push(action.id);
    });
    const botCfg = getBotConfig(view.id);
    const { profile } = recordGameOutcome({
      gameId: view.id,
      variant: view.variant,
      chaos: Boolean(view.chaos),
      vsBot: botCfg !== null,
      botLevel: botCfg?.level ?? null,
      outcome,
      abilitiesUsed: abilitiesPlayed,
    });
    const earned = evaluateGameAchievements({
      won: outcome === 'win',
      variant: view.variant,
      chaos: Boolean(view.chaos),
      vsBot: botCfg !== null,
      botLevel: botCfg?.level ?? null,
      maxBotLevel: BOT_LEVELS[BOT_LEVELS.length - 1]?.id ?? 4,
      abilitiesPlayed,
      drawsUsed: view.extra?.abilities[io]?.drawsUsed ?? 0,
      profile,
    });
    const newly = unlockAchievements(earned);
    if (newly.length > 0) sound.current.play(theme.sounds.start);
  }, [view?.id, view?.status, view?.result, io]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2_200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!cardFly) return;
    const timer = window.setTimeout(() => setCardFly(null), 900);
    return () => window.clearTimeout(timer);
  }, [cardFly]);

  useEffect(() => {
    if (!incomingEmote) return;
    const timer = window.setTimeout(() => setIncomingEmote(null), 2_400);
    return () => window.clearTimeout(timer);
  }, [incomingEmote]);

  useEffect(() => {
    if (!myEmote) return;
    const timer = window.setTimeout(() => setMyEmote(null), 2_400);
    return () => window.clearTimeout(timer);
  }, [myEmote]);

  // I banner sopra la scacchiera (toast, errore, stato connessione) la spostano in verticale senza
  // ridimensionarla: chessground mette in cache la sua posizione e la aggiorna solo su resize/scroll,
  // quindi i click finiscono su coordinate vecchie finché non forziamo un resize per invalidarla.
  useEffect(() => {
    window.dispatchEvent(new Event('resize'));
  }, [toast, error, status, view?.status]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 4_000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    const needsTick = (inCorso && view?.tc.initialMs !== null) || view?.status === 'draft';
    if (!needsTick) return;
    const timer = window.setInterval(() => setTick(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [inCorso, view?.tc.initialMs, view?.status]);

  useEffect(() => {
    const list = listeMosse.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [view?.moves.length]);

  if (gone) {
    return (
      <div class="page">
        <header class="topbar">
          <span class="wordmark">Scacchi dei Discepoli</span>
        </header>
        <main class="centered">
          <h1 class="lede small">Questa partita non esiste più</h1>
          <p class="hint">Il link è sbagliato, oppure la partita è troppo vecchia e il server l’ha cancellata.</p>
          <button class="primary" onClick={() => navigate('/')}>
            Crea una partita nuova
          </button>
        </main>
      </div>
    );
  }

  if (!view || !position) {
    return (
      <div class="page">
        <header class="topbar">
          <span class="wordmark">Scacchi dei Discepoli</span>
        </header>
        <main class="centered">
          <p class="hint">{status === 'closed' ? ERRORI.connessione : 'Carico la partita…'}</p>
        </main>
      </div>
    );
  }

  const invia = (messaggio: Parameters<GameSocket['send']>[0]) => socket.current?.send(messaggio);
  const miaMossa = inCorso && io !== null && position.turn === io && status === 'open' && !reviewing;

  const scegli = (from: string, to: string) => {
    sound.current.unlock();
    if (!position.promotes(from, to)) {
      invia({ t: 'move', uci: `${from}${to}` });
      return;
    }
    setPromotion({ from, to });
  };

  const promuovi = (lettera: string) => {
    if (!promotion) return;
    invia({ t: 'move', uci: `${promotion.from}${promotion.to}${lettera}` });
    setPromotion(null);
  };

  const resetAbilita = () => {
    setAbilityId(null);
    setAbilityFirst(null);
    setAbilityRole(null);
    setAbilitySquares([]);
    setBanOrigin(null);
    setBanMid(null);
  };

  const inviaAbilita = (id: AbilityId, payload: AbilityPayload) => {
    sound.current.play(theme.sounds.cardPlay);
    sound.current.play(theme.abilitySounds[id]);
    if (io) setCardFly({ aid: id, color: io });
    invia({ t: 'ability', id, payload });
    resetAbilita();
  };

  const avviaAbilita = (id: AbilityId) => {
    if (ABILITY_PAYLOAD_KIND[id] === 'none') {
      inviaAbilita(id, { type: 'none' });
      return;
    }
    resetAbilita();
    setAbilityId(id);
  };

  // Selezione dei bersagli direttamente sulla scacchiera (i bottoni nel pannello restano come alternativa).
  const targeting: BoardTargeting | null = (() => {
    if (!io || !inCorso || !miaMossa || !abilityId || !position.abilityTargets) return null;
    const kind = ABILITY_PAYLOAD_KIND[abilityId];
    const base = { arrows: [] as [string, string][], onCancel: resetAbilita };
    const targets = position.abilityTargets(abilityId);
    if (kind === 'file') {
      const squares = targets.flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${file}${r}`));
      return { ...base, squares, selected: [], onPick: (sq) => inviaAbilita(abilityId, { type: 'file', file: sq[0]! }) };
    }
    if (kind === 'square') {
      return { ...base, squares: targets, selected: [], onPick: (sq) => inviaAbilita(abilityId, { type: 'square', square: sq }) };
    }
    if (kind === 'squares') {
      return {
        ...base,
        squares: targets,
        selected: abilitySquares,
        onPick: (sq) =>
          setAbilitySquares((prev) => (prev.includes(sq) ? prev.filter((s) => s !== sq) : prev.length >= 3 ? prev : [...prev, sq])),
      };
    }
    if (kind === 'squarePair') {
      return {
        ...base,
        squares: targets.filter((sq) => sq !== abilityFirst),
        selected: abilityFirst ? [abilityFirst] : [],
        onPick: (sq) => {
          if (!abilityFirst) setAbilityFirst(sq);
          else inviaAbilita(abilityId, { type: 'squarePair', a: abilityFirst, b: sq });
        },
      };
    }
    if (kind === 'roleAndSquare') {
      if (abilityRole === null) return null;
      return {
        ...base,
        squares: targets,
        selected: [],
        onPick: (sq) => inviaAbilita(abilityId, { type: 'roleAndSquare', role: abilityRole as Role, square: sq }),
      };
    }
    if (kind === 'banEvasion') {
      const triples = banEvasionPaths(position.fen, io).filter(
        (t) => position.playAction?.({ kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: t } }) !== null,
      );
      const origins = [...new Set(triples.map(([o]) => o))];
      const origin = banOrigin && origins.includes(banOrigin) ? banOrigin : origins.length === 1 ? origins[0]! : null;
      if (!origin) {
        return { ...base, squares: origins, selected: [], onPick: (sq) => setBanOrigin(sq) };
      }
      const mids = [...new Set(triples.filter(([o]) => o === origin).map(([, m]) => m))];
      if (!banMid) {
        return {
          ...base,
          arrows: mids.map((m) => [origin, m] as [string, string]),
          squares: mids,
          selected: [origin],
          onPick: (sq) => setBanMid(sq),
        };
      }
      const finals = [...new Set(triples.filter(([o, m]) => o === origin && m === banMid).map(([, , f]) => f))];
      return {
        ...base,
        arrows: [[origin, banMid] as [string, string], ...finals.map((f) => [banMid, f] as [string, string])],
        squares: finals,
        selected: [origin, banMid],
        onPick: (sq) => inviaAbilita('ban-evasion', { type: 'squares', squares: [origin, banMid, sq] }),
      };
    }
    return null;
  })();

  const orologio = (color: Color): number | null => {
    const base = view.clocks[color];
    if (base === null) return null;
    const deriva = view.running === color ? Math.max(0, tick - receivedAt) : 0;
    return Math.max(0, base - deriva);
  };

  const claimAt = view.claimInMs === null ? null : receivedAt + view.claimInMs;
  const puoRivendicare = claimAt !== null && tick >= claimAt;
  const avversarioVia = io !== null && inCorso && view.seats[opposite(io)]?.connected === false;

  const pgn = () =>
    makePgn({
      names: {
        white: view.seats.white?.name ?? 'Bianco',
        black: view.seats.black?.name ?? 'Nero',
      },
      sans: view.sans,
      result: view.result,
      createdAt: view.createdAt,
      tcId: view.tc.id,
      initialMs: view.tc.initialMs,
      incrementMs: view.tc.incrementMs,
    });

  const condividi = async () => {
    const url = gameUrl(id);
    if (PUO_CONDIVIDERE) {
      try {
        await navigator.share({ title: 'Ti sfido a scacchi', text: 'Apri il link e scrivi il tuo nome:', url });
        return;
      } catch {
        // l'utente ha annullato: si può sempre copiare
      }
    }
    setCopied(await copiaTesto(url));
  };

  const risultatoFinale = risultato(view);
  const fraseFinale = view.result
    ? (() => {
        const chiave = view.result.winner === null ? 'draw' : view.result.winner === io ? 'win' : 'lose';
        return scelta(theme.phrases[chiave]);
      })()
    : null;

  const inAttesa = view.status === 'waiting';
  const puoEntrare = inAttesa && io === null && view.openSeat !== null;
  const sfidante = view.seats[view.openSeat === 'white' ? 'black' : 'white'];

  const entra = (event: Event) => {
    event.preventDefault();
    const nome = name.trim();
    if (!nome) {
      setError('Scrivi il tuo nome per entrare.');
      return;
    }
    saveName(nome);
    invia({ t: 'join', name: nome });
  };

  const offrePatta = view.drawOffer !== null && io !== null;
  const pattaMia = view.drawOffer === io;
  const offreAnnulla = view.takeback !== null && io !== null;
  const annullaMio = view.takeback === io;
  const rivincita = view.rematch.offeredBy;

  return (
    <div class="page game-page">
      <header class="topbar">
        <button class="ghost" type="button" onClick={() => navigate('/')} aria-label="Torna alla home">
          ←
        </button>
        <span class="wordmark small">Scacchi dei Discepoli</span>
        <div class="topbar-actions">
          <ThemePicker />
          <AudioControl sound={sound.current} onReducedMotionChange={setReducedMotion} />
          {view.variant === 'discepoli' ? <CodexButton /> : null}
          <button class="ghost" type="button" onClick={() => setFlipped((value) => !value)} aria-label="Gira la scacchiera">
            ⇅
          </button>
        </div>
      </header>

      {status !== 'open' ? <div class="banner">{ERRORI.connessione}</div> : null}
      {error ? <div class="banner is-error">{error}</div> : null}
      {toast ? <div class="banner is-toast">{toast}</div> : null}
      {view.chaos ? (
        <div class="banner is-chaos" role="status" data-testid="chaos-badge">
          <b>Caos · {chaosInfo(view.chaos).name}</b> — {chaosInfo(view.chaos).text}
        </div>
      ) : null}
      {reviewing ? (
        <div class="banner is-review">
          Stai rivedendo{' '}
          <button type="button" class="banner-link" onClick={tornaAlVivo}>
            torna al vivo
          </button>
        </div>
      ) : null}

      {view.series ? (
        <div class="series-score" aria-label="Punteggio di serie nelle rivincite">
          <span class="series-name">{view.series.names[0]}</span>
          <span class="series-tally">
            {view.series.wins[0]} – {view.series.wins[1]}
            {view.series.draws > 0 ? ` (${view.series.draws} ${view.series.draws === 1 ? 'patta' : 'patte'})` : ''}
          </span>
          <span class="series-name">{view.series.names[1]}</span>
        </div>
      ) : null}

      {view.result && view.result.winner === io && !reducedMotion ? <Confetti /> : null}

      {view.status === 'draft' && view.draft ? (
        <main class="game is-draft">
          <DraftScreen
            view={view}
            draft={view.draft}
            io={io}
            tick={tick}
            receivedAt={receivedAt}
            connected={status === 'open'}
            onPick={(aid) => invia({ t: 'draftPick', id: aid })}
          />
        </main>
      ) : (
      <main class="game">
        <section class="board-area">
          <PlayerRow
            view={view}
            color={orientamento === 'white' ? 'black' : 'white'}
            cloccando={orologio(orientamento === 'white' ? 'black' : 'white')}
            attivo={view.running === opposite(orientamento)}
            sotto={false}
            theme={theme}
            trofei={trofei[orientamento === 'white' ? 'black' : 'white']}
            vantaggio={
              orientamento === 'white'
                ? vantaggioMateriale < 0
                  ? -vantaggioMateriale
                  : null
                : vantaggioMateriale > 0
                  ? vantaggioMateriale
                  : null
            }
            pensa={contro_bot && botPensa && view.you !== (orientamento === 'white' ? 'black' : 'white')}
          />
          {incomingEmote ? (
            <div class={`emote-bubble ${incomingEmote.from === 'spectator' ? 'is-spectator' : ''}`} aria-live="polite">
              <EmoteIcon id={incomingEmote.id} />
              <span>
                {incomingEmote.from === 'spectator' ? 'Pubblico · ' : ''}
                {EMOTE_META[incomingEmote.id].label}
              </span>
            </div>
          ) : null}
          <AbilityCallout callout={callout} reducedMotion={reducedMotion} />
          {cardFly && !reducedMotion ? (
            <div class={`card-fly is-${cardFly.color}`} aria-hidden="true">
              <span class="card-fly-name">{NOME_ABILITA[cardFly.aid]}</span>
            </div>
          ) : null}
          <div class="board-wrap">
            <Board
              fen={displayPosition!.fen}
              orientation={orientamento}
              turn={displayPosition!.turn}
              check={displayPosition!.isCheck}
              lastMove={displayPlay && displayPlay.uci.length >= 4 ? [displayPlay.uci.slice(0, 2), displayPlay.uci.slice(2, 4)] : null}
              dests={reviewing ? new Map() : position.dests()}
              seat={io}
              interactive={inCorso && status === 'open' && !reviewing}
              theme={theme}
              pieceIdentities={pieceIdentities}
              highlightSquares={highlightSquares}
              targeting={targeting}
              onMove={scegli}
              onPremoveChange={setPremove}
              cancelPremoveToken={cancelPremoveToken}
            />
            {premove ? (
              <div class="premove-indicator">
                <span>
                  Premove {premove.from}→{premove.to}
                </span>
                <button type="button" class="ghost-button" onClick={() => setCancelPremoveToken((t) => t + 1)}>
                  Annulla
                </button>
              </div>
            ) : null}
            {promotion ? (
              <div class="promotion" role="dialog" aria-label="Scegli il pezzo">
                {PROMOZIONI.map((option) => (
                  <button type="button" class="promo" onClick={() => promuovi(option.lettera)} aria-label={option.nome}>
                    <img
                      src={
                        theme.pieceSet === 'discepoli'
                          ? pieceArtUrl(position.turn, option.role, pieceIdentities, promotion.to)
                          : `/pieces/cburnett/${position.turn === 'white' ? 'w' : 'b'}${option.role === 'knight' ? 'N' : option.role[0]!.toUpperCase()}.svg`
                      }
                      alt={option.nome}
                    />
                  </button>
                ))}
                <button type="button" class="promo-cancel" onClick={() => setPromotion(null)}>
                  Annulla
                </button>
              </div>
            ) : null}
          </div>
          <PlayerRow
            view={view}
            color={orientamento}
            cloccando={orologio(orientamento)}
            attivo={view.running === orientamento}
            sotto={true}
            theme={theme}
            trofei={trofei[orientamento]}
            vantaggio={
              orientamento === 'white'
                ? vantaggioMateriale > 0
                  ? vantaggioMateriale
                  : null
                : vantaggioMateriale < 0
                  ? -vantaggioMateriale
                  : null
            }
            pensa={contro_bot && botPensa && view.you !== orientamento}
          />
          {myEmote ? (
            <div class="emote-bubble is-mine" data-testid="my-emote-bubble" aria-live="polite">
              <EmoteIcon id={myEmote.id} />
              <span>{EMOTE_META[myEmote.id].label}</span>
            </div>
          ) : null}
        </section>

        <aside class="side">
          {puoEntrare && sfidante ? (
            <form class="card share" onSubmit={entra}>
              <p class="challenge">{sfidante.name} ti sfida a scacchi</p>
              <p class="hint">
                {tempoLabel(view)} · {VARIANTS.find((v) => v.id === view.variant)?.name ?? view.variant}
              </p>
              <label class="field">
                <span class="label">Il tuo nome</span>
                <input
                  class="input"
                  value={name}
                  maxLength={20}
                  onInput={(event) => setName((event.target as HTMLInputElement).value)}
                  placeholder="Come ti chiami"
                  autofocus
                />
              </label>
              <button class="primary" type="submit">
                Entra nella partita
              </button>
            </form>
          ) : null}

          {inAttesa && io !== null ? (
            <div class="card share">
              <p class="card-title">Manda il link a chi vuoi sfidare</p>
              <output class="link">{gameUrl(id)}</output>
              <div class="row">
                <button class="primary" type="button" onClick={condividi}>
                  {copied ? 'Copiato' : PUO_CONDIVIDERE ? 'Condividi' : 'Copia il link'}
                </button>
                <button
                  class="ghost-button"
                  type="button"
                  onClick={async () => setCopied(await copiaTesto(gameUrl(id)))}
                >
                  {copied ? 'Copiato' : 'Copia'}
                </button>
              </div>
              <p class="hint">Appena entra, la partita parte da sola.</p>
            </div>
          ) : null}

          {inAttesa && io === null && !puoEntrare ? (
            <div class="card share">
              <p class="hint">I due posti sono già occupati: puoi guardare la partita.</p>
            </div>
          ) : null}

          {risultatoFinale ? (
            <div class="card result">
              <p class="result-title">{risultatoFinale.titolo}</p>
              <p class="result-detail">{risultatoFinale.dettaglio}</p>
              {fraseFinale ? <p class="hint">{fraseFinale}</p> : null}
              <div class="row">
                {io ? (
                  rivincita === null ? (
                    <button class="primary" type="button" onClick={() => invia({ t: 'rematch', a: 'offer' })}>
                      Rivincita
                    </button>
                  ) : rivincita === io ? (
                    <>
                      <span class="hint">In attesa che accetti…</span>
                      <button class="ghost-button" type="button" onClick={() => invia({ t: 'rematch', a: 'decline' })}>
                        Annulla
                      </button>
                    </>
                  ) : (
                    <>
                      <button class="primary" type="button" onClick={() => invia({ t: 'rematch', a: 'accept' })}>
                        Accetta la rivincita
                      </button>
                      <button class="ghost-button" type="button" onClick={() => invia({ t: 'rematch', a: 'decline' })}>
                        No
                      </button>
                    </>
                  )
                ) : null}
              </div>
              <div class="row">
                <button
                  class="ghost-button"
                  type="button"
                  data-testid="share-card-btn"
                  onClick={() => downloadShareCard(view, gioco!.positions[liveIndex]!.fen)}
                >
                  <img src="/icons/condividi.svg" alt="" width="15" height="15" style="vertical-align:middle;margin-right:5px" />
                  Cartolina PNG
                </button>
                <button
                  class="ghost-button"
                  type="button"
                  onClick={async () => {
                    const ok = await copiaTesto(pgn());
                    setCopied(ok);
                    setError(ok ? null : 'Copia non disponibile: scarica il PGN.');
                  }}
                >
                  {copied ? 'PGN copiato' : 'Copia il PGN'}
                </button>
                <a class="ghost-button" href={`data:text/plain;charset=utf-8,${encodeURIComponent(pgn())}`} download={`scacchi-${id}.pgn`}>
                  Scarica il PGN
                </a>
              </div>
              {gioco ? (
                <RecapPanel
                  gameId={view.id}
                  positions={gioco.positions}
                  moves={view.moves}
                  plays={gioco.plays}
                  onJumpToPly={vaiA}
                />
              ) : null}
            </div>
          ) : null}

          <SpectatorVoteBar view={view} onVote={(pick) => invia({ t: 'spectator_vote', pick })} />

          {offrePatta ? (
            <div class="card offer">
              <p class="hint">
                {pattaMia ? 'Hai proposto la patta.' : `${view.seats[opposite(io!)]?.name ?? 'L’avversario'} propone la patta.`}
              </p>
              {pattaMia ? null : (
                <div class="row">
                  <button class="primary" type="button" onClick={() => invia({ t: 'draw', a: 'accept' })}>
                    Accetta
                  </button>
                  <button class="ghost-button" type="button" onClick={() => invia({ t: 'draw', a: 'decline' })}>
                    Continua a giocare
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {offreAnnulla ? (
            <div class="card offer">
              <p class="hint">
                {annullaMio
                  ? 'Hai chiesto di annullare la tua mossa.'
                  : `${view.seats[opposite(io!)]?.name ?? 'L’avversario'} chiede di annullare la mossa.`}
              </p>
              {annullaMio ? null : (
                <div class="row">
                  <button class="primary" type="button" onClick={() => invia({ t: 'takeback', a: 'accept' })}>
                    Va bene
                  </button>
                  <button class="ghost-button" type="button" onClick={() => invia({ t: 'takeback', a: 'decline' })}>
                    No
                  </button>
                </div>
              )}
            </div>
          ) : null}

          {avversarioVia && io ? (
            <div class="card offer">
              <p class="hint">
                {view.seats[opposite(io)]?.name} non è connesso
                {puoRivendicare ? '.' : ` da poco: la vittoria si può rivendicare tra ${Math.ceil((claimAt! - tick) / 1000)} s.`}
              </p>
              {puoRivendicare ? (
                <button class="primary" type="button" onClick={() => invia({ t: 'claim' })}>
                  Rivendica la vittoria
                </button>
              ) : null}
            </div>
          ) : null}

          <div class="card moves-card">
            <div class="moves-head">
              <span class="label">Mosse</span>
              <div class="history-nav">
                <button type="button" class="ghost-button" title="Prima mossa (Home)" onClick={() => vaiA(0)} disabled={viewIndex === 0}>
                  «
                </button>
                <button
                  type="button"
                  class="ghost-button"
                  title="Mossa precedente (←)"
                  onClick={() => vaiA(viewIndex - 1)}
                  disabled={viewIndex === 0}
                >
                  ‹
                </button>
                <button
                  type="button"
                  class="ghost-button"
                  title="Mossa successiva (→)"
                  onClick={() => vaiA(viewIndex + 1)}
                  disabled={viewIndex === liveIndex}
                >
                  ›
                </button>
                <button type="button" class="ghost-button" title="Torna al vivo (End)" onClick={tornaAlVivo} disabled={viewIndex === liveIndex}>
                  »
                </button>
              </div>
              <span class="hint">{tempoLabel(view)}</span>
            </div>
            {view.sans.length === 0 ? (
              <p class="hint">Ancora nessuna mossa.</p>
            ) : (
              <ol class="moves" ref={listeMosse}>
                {view.sans.map((san, index) => (
                  <li key={index} class={`move ${index % 2 === 0 ? 'is-white' : 'is-black'}`}>
                    {index % 2 === 0 ? <span class="move-number">{(index / 2 + 1) + '.'}</span> : null}
                    <button
                      type="button"
                      class={`move-san ${index + 1 === viewIndex ? 'is-current' : ''}`}
                      onClick={() => vaiA(index + 1)}
                    >
                      {view.labels?.[index] ?? san}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {io || view.status !== 'ended' ? (
            <div class="card emote-panel">
              <div class="emote-panel-head">
                <span class="label">{io ? 'Reazioni rapide' : 'Tifo dal pubblico'}</span>
                <button
                  class="ghost"
                  type="button"
                  aria-pressed={emotesMuted}
                  onClick={() => {
                    const next = !emotesMuted;
                    setEmotesMuted(next);
                    saveEmotesMuted(next);
                  }}
                >
                  {emotesMuted
                    ? io
                      ? 'Reazioni avversario silenziate'
                      : 'Reazioni silenziate'
                    : io
                      ? 'Silenzia le reazioni dell’avversario'
                      : 'Silenzia le reazioni'}
                </button>
              </div>
              <EmotePicker
                cooldownMs={EMOTE_COOLDOWN_MS}
                onSend={(emoteId) => {
                  invia({ t: 'emote', id: emoteId });
                  sound.current.play(EMOTE_POP);
                  setMyEmote({ id: emoteId, at: Date.now() });
                }}
              />
            </div>
          ) : null}

          {io ? (
            <div class="actions">
              {inCorso ? (
                <>
                  {view.drawOffer === null ? (
                    <button class="ghost-button" type="button" onClick={() => invia({ t: 'draw', a: 'offer' })}>
                      Proponi patta
                    </button>
                  ) : null}
                  {view.takeback === null && position.turn !== io && view.moves.length > 0 ? (
                    <button class="ghost-button" type="button" onClick={() => invia({ t: 'takeback', a: 'offer' })}>
                      Annulla la mia mossa
                    </button>
                  ) : null}
                  {confermaAbbandono ? (
                    <div class="resign-confirm" role="group" aria-label="Conferma abbandono partita">
                      <span class="resign-confirm-label">Abbandonare la partita?</span>
                      <button
                        class="resign-confirm-btn is-yes"
                        type="button"
                        onClick={() => {
                          setConfermaAbbandono(false);
                          invia({ t: 'resign' });
                        }}
                      >
                        Conferma abbandono
                      </button>
                      <button class="resign-confirm-btn is-no" type="button" onClick={() => setConfermaAbbandono(false)}>
                        Annulla
                      </button>
                    </div>
                  ) : (
                    <button
                      class="ghost-button is-danger resign-button"
                      type="button"
                      onClick={() => setConfermaAbbandono(true)}
                    >
                      <svg class="flag-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
                        <path
                          d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.6"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                        <line x1="4" y1="22" x2="4" y2="15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                      </svg>
                      Abbandona
                    </button>
                  )}
                </>
              ) : null}
            </div>
          ) : (
            <p class="hint">Stai guardando la partita.</p>
          )}

          <p class={`turn-line ${miaMossa ? 'is-mine' : ''}`}>
            {inCorso
              ? miaMossa
                ? 'Tocca a te'
                : `Tocca a ${view.seats[position.turn]?.name ?? nomeColore(position.turn)}`
              : null}
          </p>

          {io && inCorso && position.extra && position.abilityTargets
            ? (() => {
                const stato = position.extra.abilities[io];
                const myView = view.extra?.abilities[io];
                const mano = myView?.hand ?? stato.hand;
                const drawsUsed = myView?.drawsUsed ?? stato.drawsUsed;
                const conteggi = new Map<AbilityId, number>();
                for (const aid of mano) conteggi.set(aid, (conteggi.get(aid) ?? 0) + 1);
                const disponibili = [...conteggi.keys()];
                const totale = disponibili.length;
                return (
                  <section class="card abilities hand-dock" aria-label="Le tue carte abilità">
                    <div class="hand-header">
                      <span class="hand-label">La tua mano</span>
                      <span class="hand-draws-pill">
                        Pescate {drawsUsed}/{MAX_DRAWS_PER_PLAYER}
                        {drawsUsed >= MAX_DRAWS_PER_PLAYER ? ' · finite' : ''}
                      </span>
                    </div>
                    {abilityId === null ? (
                      totale === 0 ? (
                        <div class="card hand-empty">
                          <p class="hint">
                            {drawsUsed < MAX_DRAWS_PER_PLAYER
                              ? 'Nessuna carta in mano. Dai scacco per pescarne una!'
                              : 'Hai esaurito tutte le carte.'}
                          </p>
                        </div>
                      ) : (
                      <div class={`hand-fan ${totale >= 4 ? 'is-crowded' : ''}`}>
                        {disponibili.map((aid, idx) => {
                          const copie = conteggi.get(aid) ?? 1;
                          const modulo = ABILITIES[aid];
                          const personaggio = CHARACTERS[modulo.characterId];
                          const nomePersonaggio = personaggio?.nameByColor?.[io] ?? personaggio?.name ?? modulo.characterId;
                          const preview = view.abilityPreview?.[aid];
                          const senzaBersagli = miaMossa && preview === 0;
                          const stato3 = miaMossa && !senzaBersagli ? 'is-ready' : 'is-waiting';
                          const center = (totale - 1) / 2;
                          const offset = idx - center;
                          const maxAngle = totale <= 3 ? 3.5 : 2.2;
                          const rot = `${(offset * maxAngle).toFixed(2)}deg`;
                          const liftY = `${Math.round(Math.abs(offset) * Math.abs(offset) * 3)}px`;
                          return (
                            <article
                              class={`ability-card hand-card ${stato3} ${isEcoAbility(aid) ? 'is-eco' : ''}`}
                              key={aid}
                              style={{ '--fan-rot': rot, '--fan-y': liftY } as Record<string, string>}
                            >
                              {isEcoAbility(aid) ? <span class="eco-badge">Eco</span> : null}
                              {copie > 1 ? <span class="dup-badge">×{copie}</span> : null}
                              <div class="hand-card-top">
                                {personaggio ? (
                                  <div class="ability-card-portrait">
                                    <img src={characterArtUrl(io, personaggio.role, personaggio.pair)} alt={nomePersonaggio} />
                                  </div>
                                ) : null}
                                <p class="ability-card-name">{nomePersonaggio}</p>
                                <p class="hand-card-ability">{NOME_ABILITA[aid]}</p>
                              </div>
                              <div class="hand-card-body">
                                {preview !== undefined ? (
                                  <span class="preview-pill">
                                    {preview === 0 ? 'Nessun bersaglio' : `Coinvolge ${preview} ${preview === 1 ? 'pezzo' : 'pezzi'}`}
                                  </span>
                                ) : null}
                                <p class="ability-card-desc">{modulo.text}</p>
                              </div>
                              <button
                                class="use-btn"
                                type="button"
                                disabled={!miaMossa || senzaBersagli}
                                onClick={() => avviaAbilita(aid)}
                              >
                                {!miaMossa ? 'Attendi' : senzaBersagli ? 'Nessun bersaglio' : 'Attiva'}
                              </button>
                            </article>
                          );
                        })}
                      </div>
                      )
                    ) : (
                      <div class="card ability-target">
                      <p class="hint">{nomeAbilita(abilityId, io)}</p>
                      {ABILITY_PAYLOAD_KIND[abilityId] === 'file' ? (
                      <div class="row">
                        {position.abilityTargets(abilityId).map((file) => (
                          <button class="ghost-button" type="button" onClick={() => inviaAbilita(abilityId, { type: 'file', file })}>
                            {file}
                          </button>
                        ))}
                        <button class="ghost-button" type="button" onClick={resetAbilita}>
                          Annulla
                        </button>
                      </div>
                    ) : ABILITY_PAYLOAD_KIND[abilityId] === 'square' ? (
                      <div class="row">
                        {position.abilityTargets(abilityId).map((square) => (
                          <button class="ghost-button" type="button" onClick={() => inviaAbilita(abilityId, { type: 'square', square })}>
                            {square}
                          </button>
                        ))}
                        <button class="ghost-button" type="button" onClick={resetAbilita}>
                          Annulla
                        </button>
                      </div>
                    ) : ABILITY_PAYLOAD_KIND[abilityId] === 'banEvasion' ? (
                      (() => {
                        const validTriples = banEvasionPaths(position.fen, io).filter(
                          (triple) =>
                            position.playAction?.({
                              kind: 'ability',
                              id: 'ban-evasion',
                              payload: { type: 'squares', squares: triple },
                            }) !== null,
                        );
                        const origins = [...new Set(validTriples.map(([o]) => o))];
                        const activeOrigin = banOrigin && origins.includes(banOrigin) ? banOrigin : origins.length === 1 ? origins[0]! : null;
                        const mids = activeOrigin
                          ? [...new Set(validTriples.filter(([o]) => o === activeOrigin).map(([, m]) => m))]
                          : [];
                        const finals =
                          activeOrigin && banMid
                            ? [...new Set(validTriples.filter(([o, m]) => o === activeOrigin && m === banMid).map(([, , f]) => f))]
                            : [];
                        if (validTriples.length === 0) {
                          return (
                            <div class="row">
                              <p class="hint">Nessun doppio salto legale disponibile ora.</p>
                              <button class="ghost-button" type="button" onClick={resetAbilita}>
                                Annulla
                              </button>
                            </div>
                          );
                        }
                        if (!activeOrigin) {
                          return (
                            <div class="row">
                              <p class="hint">Scegli il cavallo di partenza:</p>
                              {origins.map((sq) => (
                                <button key={sq} class="ghost-button" type="button" onClick={() => setBanOrigin(sq)}>
                                  {sq}
                                </button>
                              ))}
                              <button class="ghost-button" type="button" onClick={resetAbilita}>
                                Annulla
                              </button>
                            </div>
                          );
                        }
                        if (!banMid) {
                          return (
                            <div class="row">
                              <p class="hint">Cavallo in {activeOrigin}: scegli la prima casa libera (1° salto).</p>
                              {mids.map((sq) => (
                                <button key={sq} class="ghost-button" type="button" onClick={() => setBanMid(sq)}>
                                  {sq}
                                </button>
                              ))}
                              {origins.length > 1 ? (
                                <button class="ghost-button" type="button" onClick={() => setBanOrigin(null)}>
                                  Indietro
                                </button>
                              ) : null}
                              <button class="ghost-button" type="button" onClick={resetAbilita}>
                                Annulla
                              </button>
                            </div>
                          );
                        }
                        return (
                          <div class="row">
                            <p class="hint">
                              {activeOrigin} → {banMid}: scegli la casa finale (2° salto, può catturare).
                            </p>
                            {finals.map((sq) => (
                              <button
                                key={sq}
                                class="ghost-button"
                                type="button"
                                onClick={() =>
                                  inviaAbilita('ban-evasion', {
                                    type: 'squares',
                                    squares: [activeOrigin, banMid, sq],
                                  })
                                }
                              >
                                {sq}
                              </button>
                            ))}
                            <button class="ghost-button" type="button" onClick={() => setBanMid(null)}>
                              Indietro
                            </button>
                            <button class="ghost-button" type="button" onClick={resetAbilita}>
                              Annulla
                            </button>
                          </div>
                        );
                      })()
                    ) : ABILITY_PAYLOAD_KIND[abilityId] === 'squares' ? (
                      <div class="row">
                        <p class="hint">Scegli da 1 a 3 case, poi conferma.</p>
                        {position.abilityTargets(abilityId).map((square) => {
                          const scelta = abilitySquares.includes(square);
                          return (
                            <button
                              class="ghost-button"
                              type="button"
                              aria-pressed={scelta}
                              onClick={() =>
                                setAbilitySquares((prev) =>
                                  scelta ? prev.filter((s) => s !== square) : prev.length >= 3 ? prev : [...prev, square],
                                )
                              }
                            >
                              {scelta ? `✓ ${square}` : square}
                            </button>
                          );
                        })}
                        <button
                          class="ghost-button"
                          type="button"
                          disabled={abilitySquares.length === 0}
                          onClick={() => inviaAbilita(abilityId, { type: 'squares', squares: abilitySquares })}
                        >
                          Conferma
                        </button>
                        <button class="ghost-button" type="button" onClick={resetAbilita}>
                          Annulla
                        </button>
                      </div>
                    ) : ABILITY_PAYLOAD_KIND[abilityId] === 'squarePair' ? (
                      <div class="row">
                        <p class="hint">{abilityFirst ? `Prima casa: ${abilityFirst}. Scegli la seconda.` : 'Scegli la prima casa.'}</p>
                        {position
                          .abilityTargets(abilityId)
                          .filter((square) => square !== abilityFirst)
                          .map((square) => (
                            <button
                              class="ghost-button"
                              type="button"
                              onClick={() => {
                                if (!abilityFirst) {
                                  setAbilityFirst(square);
                                  return;
                                }
                                inviaAbilita(abilityId, { type: 'squarePair', a: abilityFirst, b: square });
                              }}
                            >
                              {square}
                            </button>
                          ))}
                        <button class="ghost-button" type="button" onClick={resetAbilita}>
                          Annulla
                        </button>
                      </div>
                    ) : (
                      <div class="row">
                        {abilityRole === null ? (
                          [...new Set(position.extra.capturedOwn[io].filter((role) => role !== 'queen'))].map((role) => (
                            <button class="ghost-button" type="button" onClick={() => setAbilityRole(role)}>
                              {role}
                            </button>
                          ))
                        ) : (
                          position.abilityTargets(abilityId).map((square) => (
                            <button
                              class="ghost-button"
                              type="button"
                              onClick={() => inviaAbilita(abilityId, { type: 'roleAndSquare', role: abilityRole as Role, square })}
                            >
                              {square}
                            </button>
                          ))
                        )}
                        <button class="ghost-button" type="button" onClick={resetAbilita}>
                          Annulla
                        </button>
                      </div>
                      )}
                      </div>
                    )}
                  </section>
                );
              })()
            : null}
        </aside>
      </main>
      )}
    </div>
  );
};
