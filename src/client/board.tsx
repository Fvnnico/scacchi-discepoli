import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { DrawShape } from 'chessground/draw';
import type { Dests, Key } from 'chessground/types';
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { Color } from '../shared/variant.ts';
import type { Theme } from '../shared/themes.ts';
import type { Pair } from './pieceIdentity.ts';
import { pieceArtUrl } from './pieceIdentity.ts';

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

const toChessgroundDests = (dests: Map<string, string[]>): Dests => new Map([...dests] as [Key, Key[]][]);

export const Board = (props: BoardProps) => {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const onMove = useRef(props.onMove);
  onMove.current = props.onMove;
  const onPremoveChange = useRef(props.onPremoveChange);
  onPremoveChange.current = props.onPremoveChange;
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
      animation: { enabled: false, duration: 220 },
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

  useEffect(() => {
    if (!host.current || props.theme.pieceSet !== 'discepoli') return;
    const identities = props.pieceIdentities ?? new Map<string, Pair>();
    const pieces = host.current.querySelectorAll('piece.rook, piece.bishop, piece.knight');
    for (const el of pieces) {
      const square = (el as unknown as { cgKey?: string }).cgKey;
      if (!square) continue;
      const color: Color = el.classList.contains('white') ? 'white' : 'black';
      const role = el.classList.contains('rook') ? 'rook' : el.classList.contains('bishop') ? 'bishop' : 'knight';
      (el as HTMLElement).style.backgroundImage = `url(${pieceArtUrl(color, role, identities, square)})`;
    }
    // il DOM dei pezzi è ricreato da chessground dentro set(): questo effetto deve girare dopo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fen, props.theme, props.pieceIdentities, props.orientation]);

  const cells: JSX.Element[] = [];
  if (targeting) {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const file = props.orientation === 'white' ? col : 7 - col;
        const rank = props.orientation === 'white' ? 7 - row : row;
        const sq = `${FILES[file]}${RANKS[rank]}`;
        const legal = targeting.squares.includes(sq);
        const chosen = targeting.selected.includes(sq);
        cells.push(
          <div
            key={sq}
            data-sq={sq}
            class={`target-cell ${legal ? 'is-target' : ''} ${chosen ? 'is-chosen' : ''}`}
            onClick={() => {
              if (legal) targeting.onPick(sq);
            }}
          />,
        );
      }
    }
  }

  return (
    <div class="board">
      <div class={`board-host theme-${props.theme.pieceSet}`} ref={host} />
      {targeting ? (
        <div
          class="target-layer"
          aria-hidden="true"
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
