import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { DrawShape } from 'chessground/draw';
import type { Dests, Key } from 'chessground/types';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Color } from '../shared/variant.ts';
import type { Theme } from '../shared/themes.ts';
import type { Pair } from './pieceIdentity.ts';
import { pieceArtUrl, pieceBoard } from './pieceIdentity.ts';
import { getReducedMotion, REDUCED_MOTION_CHANGE_EVENT } from './storage.ts';

export interface Premove {
  from: string;
  to: string;
}

export interface BoardProps {
  fen: string;
  orientation: Color;
  turn: Color;
  check: boolean;
  lastMove: [string, string] | null;
  dests: Map<string, string[]>;
  /** Colore controllato da chi guarda questa scacchiera (null = solo spettatore). */
  seat: Color | null;
  /** Se false (es. revisione storico) non si possono muovere pezzi né registrare premove. */
  interactive: boolean;
  theme: Theme;
  /** Identità (standard/variante) per casa, solo per il tema Discepoli: distingue Deso/Jodus, Crista/Living, Vnder/Looping. */
  pieceIdentities?: Map<string, Pair>;
  /** Case toccate dall'ultima abilità usata, da evidenziare (nessun effetto sulle regole, solo visivo). */
  highlightSquares?: string[];
  /** Modalità bersagli: le case legali si illuminano e si clicca direttamente sulla scacchiera. */
  targeting?: BoardTargeting | null;
  onMove(from: string, to: string): void;
  /** Notifica quando un premove viene registrato o annullato (dall'utente o perché eseguito/scartato). */
  onPremoveChange?(premove: Premove | null): void;
  /** Incrementare questo numero richiede l'annullamento del premove in corso (bottone "Annulla"). */
  cancelPremoveToken?: number;
}

export interface BoardTargeting {
  squares: string[];
  selected: string[];
  arrows: [string, string][];
  onPick(square: string): void;
  onCancel(): void;
}

const FILES = 'abcdefgh';
const RANKS = '12345678';

type PieceEl = HTMLElement & { cgKey?: string; cgArtPair?: Pair };
const TRACKED = ['rook', 'bishop', 'knight'] as const;
const FEN_CHAR: Record<string, string> = { rook: 'r', bishop: 'b', knight: 'n' };

let cachedBoardFen = '';
let cachedBoardMap = new Map<string, string>();
const memoPieceBoard = (fen: string): Map<string, string> => {
  if (fen !== cachedBoardFen) {
    cachedBoardFen = fen;
    cachedBoardMap = pieceBoard(fen);
  }
  return cachedBoardMap;
};

const setBg = (el: HTMLElement, value: string) => {
  if (el.style.backgroundImage !== value) el.style.backgroundImage = value;
};

/**
 * Imposta (o ripulisce) l'immagine inline di Torri/Alfieri/Cavalli. Se il pezzo di chessground sulla
 * sua casa coincide col FEN autorevole usa le identità calcolate; altrimenti (mossa ottimistica,
 * drag in corso) conserva la coppia già assegnata al nodo, così il pezzo non cambia personaggio.
 */
export const syncPieceArt = (
  host: HTMLElement,
  state: { fen: string; identities: Map<string, Pair> | undefined; discepoli: boolean },
) => {
  const pieces = host.querySelectorAll<PieceEl>('piece');
  if (!state.discepoli) {
    for (const el of pieces) {
      if (el.style.backgroundImage) el.style.backgroundImage = '';
      el.cgArtPair = undefined;
    }
    return;
  }
  const identities = state.identities ?? new Map<string, Pair>();
  const board = memoPieceBoard(state.fen);
  const dragging = host.querySelector<PieceEl>('piece.dragging');
  for (const el of pieces) {
    const role = TRACKED.find((r) => el.classList.contains(r));
    if (!role) {
      // es. il fantasma riusato per un pedone dopo un drag di un cavallo
      if (el.style.backgroundImage) el.style.backgroundImage = '';
      el.cgArtPair = undefined;
      continue;
    }
    const color: Color = el.classList.contains('white') ? 'white' : 'black';
    const isGhost = el.classList.contains('ghost');
    const square = isGhost ? dragging?.cgKey : el.cgKey;
    if (!square) {
      if (el.cgArtPair) setBg(el, `url(${pieceArtUrl(color, role, new Map([['x', el.cgArtPair]]), 'x')})`);
      continue;
    }
    const ch = color === 'white' ? FEN_CHAR[role]!.toUpperCase() : FEN_CHAR[role]!;
    const authoritative = board.get(square) === ch;
    let pair: Pair | undefined;
    if (authoritative) pair = identities.get(square) ?? 'standard';
    else pair = el.cgArtPair ?? identities.get(square) ?? 'standard';
    if (!isGhost) el.cgArtPair = pair;
    setBg(el, `url(${pieceArtUrl(color, role, new Map([[square, pair]]), square)})`);
  }
};

const toChessgroundDests = (dests: Map<string, string[]>): Dests => new Map([...dests] as [Key, Key[]][]);

export const Board = (props: BoardProps) => {
  const host = useRef<HTMLDivElement>(null);
  const targetLayerRef = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMove = useRef(props.onMove);
  onMove.current = props.onMove;
  const onPremoveChange = useRef(props.onPremoveChange);
  onPremoveChange.current = props.onPremoveChange;
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => getReducedMotion());

  useEffect(() => {
    const onMotionChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      setReducedMotion(typeof detail === 'boolean' ? detail : getReducedMotion());
    };
    window.addEventListener(REDUCED_MOTION_CHANGE_EVENT, onMotionChange);
    return () => window.removeEventListener(REDUCED_MOTION_CHANGE_EVENT, onMotionChange);
  }, []);

  // Mentre è attiva la selezione bersagli di un'abilità, niente frecce disegnate né premove:
  // l'overlay .target-layer intercetta già i click, ma disabilitiamo anche la config chessground.
  const targetingActive = !!props.targeting;

  useEffect(() => {
    if (!host.current) return;
    const el = host.current;
    api.current = Chessground(el, {
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turn,
      coordinates: true,
      animation: { enabled: !reducedMotion, duration: 180 },
      highlight: { lastMove: true, check: true },
      draggable: { enabled: true, showGhost: true },
      selectable: { enabled: true },
      drawable: { enabled: !targetingActive, visible: true },
      movable: {
        free: false,
        color: props.interactive && props.seat ? props.seat : undefined,
        dests: toChessgroundDests(props.dests),
        showDests: true,
        events: {
          after: (from: Key, to: Key) => onMove.current(from, to),
        },
      },
      premovable: {
        enabled: props.interactive && !!props.seat && !targetingActive,
        showDests: true,
        events: {
          set: (orig: Key, dest: Key) => onPremoveChange.current?.({ from: orig, to: dest }),
          unset: () => onPremoveChange.current?.(null),
        },
      },
    });
    // il right-click è sempre instradato al disegno freccie/cerchi da chessground,
    // quindi l'annullamento del premove col tasto destro richiede un listener dedicato
    const onContextMenu = () => api.current?.cancelPremove();
    el.addEventListener('contextmenu', onContextMenu);
    return () => {
      el.removeEventListener('contextmenu', onContextMenu);
      api.current?.destroy();
      api.current = null;
    };
    // la scacchiera si crea una volta sola; gli aggiornamenti passano da set()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.set({
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turn,
      check: props.check,
      lastMove: props.lastMove ? (props.lastMove as Key[]) : undefined,
      animation: { enabled: !reducedMotion, duration: 180 },
      movable: {
        color: props.interactive && props.seat ? props.seat : undefined,
        dests: toChessgroundDests(props.dests),
      },
      drawable: {
        enabled: !targetingActive,
      },
      premovable: {
        enabled: props.interactive && !!props.seat && !targetingActive,
      },
    });
  }, [
    props.fen,
    props.orientation,
    props.turn,
    props.check,
    props.lastMove,
    props.seat,
    props.interactive,
    props.dests,
    targetingActive,
    reducedMotion,
  ]);

  useEffect(() => {
    // deve girare dopo l'effetto .set() sopra, quando il turno passa al colore del giocatore:
    // playPremove() tenta la mossa in sospeso sulla posizione corrente e la scarta se non più legale
    if (props.interactive && props.seat && props.turn === props.seat && !targetingActive) {
      api.current?.playPremove();
    }
  }, [props.turn, props.seat, props.interactive, targetingActive]);

  useEffect(() => {
    if (props.cancelPremoveToken === undefined) return;
    api.current?.cancelPremove();
  }, [props.cancelPremoveToken]);

  useEffect(() => {
    const shapes: DrawShape[] = (props.highlightSquares ?? []).map((square) => ({
      orig: square as Key,
      brush: 'yellow',
    }));
    for (const [orig, dest] of props.targeting?.arrows ?? []) {
      shapes.push({ orig: orig as Key, dest: dest as Key, brush: 'green' });
    }
    api.current?.setAutoShapes(shapes);
  }, [props.highlightSquares, props.targeting?.arrows]);

  const targeting = props.targeting ?? null;
  // Il listener di Esc è registrato una volta sola al mount (non quando compare il targeting):
  // gli effetti di Preact girano dopo il paint e un Esc rapido su un runner lento andava perso.
  const onCancel = useRef<(() => void) | null>(null);
  onCancel.current = targeting ? targeting.onCancel : null;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Applica l'arte dei Discepoli ai <piece>. Chessground ricicla/sposta i nodi in un suo
  // requestAnimationFrame (e durante drag/click ottimistici), quindi osserviamo il DOM ma
  // saltiamo le mutazioni di transform sui nodi .dragging e coalesciamo con rAF.
  const artState = useRef({ fen: props.fen, identities: props.pieceIdentities, discepoli: props.theme.pieceSet === 'discepoli' });
  artState.current = { fen: props.fen, identities: props.pieceIdentities, discepoli: props.theme.pieceSet === 'discepoli' };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let rafId: number | null = null;
    const schedule = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncPieceArt(el, artState.current);
      });
    };
    syncPieceArt(el, artState.current);
    const observer = new MutationObserver((records) => {
      // Ignora il hot-path 60fps del trascinamento: solo style/transform su piece.dragging.
      const onlyDraggingStyle = records.every(
        (r) =>
          r.type === 'attributes' &&
          r.attributeName === 'style' &&
          r.target instanceof HTMLElement &&
          r.target.classList.contains('dragging'),
      );
      if (onlyDraggingStyle) return;
      schedule();
    });
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (host.current) syncPieceArt(host.current, artState.current);
    const id = requestAnimationFrame(() => {
      if (host.current) syncPieceArt(host.current, artState.current);
    });
    return () => cancelAnimationFrame(id);
  }, [props.fen, props.theme, props.pieceIdentities, props.orientation]);

  const handleTargetKeyDown = (event: KeyboardEvent) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const layer = targetLayerRef.current;
    if (!layer) return;
    const buttons = Array.from(layer.querySelectorAll<HTMLButtonElement>('button.target-cell.is-target'));
    if (buttons.length === 0) return;
    const idx = buttons.indexOf(event.currentTarget as HTMLButtonElement);
    if (idx === -1) return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = buttons[(idx + delta + buttons.length) % buttons.length];
    next?.focus();
  };

  const cells: JSX.Element[] = [];
  if (targeting) {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const file = props.orientation === 'white' ? col : 7 - col;
        const rank = props.orientation === 'white' ? 7 - row : row;
        const sq = `${FILES[file]}${RANKS[rank]}`;
        const legal = targeting.squares.includes(sq);
        const chosen = targeting.selected.includes(sq);
        if (legal) {
          cells.push(
            <button
              key={sq}
              type="button"
              data-sq={sq}
              aria-label={`Bersaglio ${sq}${chosen ? ' (selezionato)' : ''}`}
              aria-pressed={chosen}
              class={`target-cell is-target ${chosen ? 'is-chosen' : ''}`}
              onClick={() => targeting.onPick(sq)}
              onKeyDown={handleTargetKeyDown}
            />,
          );
        } else {
          cells.push(<div key={sq} data-sq={sq} class={`target-cell ${chosen ? 'is-chosen' : ''}`} aria-hidden="true" />);
        }
      }
    }
  }

  return (
    <div class="board">
      <div class={`board-host theme-${props.theme.pieceSet}`} ref={host} />
      <div class="sr-only" aria-live="polite" aria-atomic="true">
        {targeting
          ? `Selezione bersaglio attiva: ${targeting.squares.length} case disponibili. Usa Tab o le frecce per scegliere, Invio per confermare, Esc per annullare.`
          : ''}
      </div>
      {targeting ? (
        <div
          ref={targetLayerRef}
          class="target-layer"
          role="group"
          aria-label="Selezione bersaglio abilità"
          onContextMenu={(event) => {
            event.preventDefault();
            targeting.onCancel();
          }}
        >
          {cells}
        </div>
      ) : null}
    </div>
  );
};
