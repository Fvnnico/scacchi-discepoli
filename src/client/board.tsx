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

export interface BoardProps {
  fen: string;
  orientation: Color;
  turn: Color;
  check: boolean;
  lastMove: [string, string] | null;
  dests: Map<string, string[]>;
  movable: boolean;
  theme: Theme;
  /** Identità (standard/variante) per casa, solo per il tema Discepoli: distingue Deso/Jodus, Crista/Living, Vnder/Looping. */
  pieceIdentities?: Map<string, Pair>;
  /** Case toccate dall'ultima abilità usata, da evidenziare (nessun effetto sulle regole, solo visivo). */
  highlightSquares?: string[];
  /** Modalità bersagli: le case legali si illuminano e si clicca direttamente sulla scacchiera. */
  targeting?: BoardTargeting | null;
  onMove(from: string, to: string): void;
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

  useEffect(() => {
    if (!host.current) return;
    api.current = Chessground(host.current, {
      fen: props.fen,
      orientation: props.orientation,
      turnColor: props.turn,
      coordinates: true,
      animation: { enabled: false, duration: 220 },
      highlight: { lastMove: true, check: true },
      draggable: { enabled: true, showGhost: true },
      selectable: { enabled: true },
      movable: {
        free: false,
        color: props.movable ? props.turn : undefined,
        dests: toChessgroundDests(props.dests),
        showDests: true,
        events: {
          after: (from: Key, to: Key) => onMove.current(from, to),
        },
      },
    });
    return () => {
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
        color: props.movable ? props.turn : undefined,
        dests: toChessgroundDests(props.dests),
      },
    });
  }, [props.fen, props.orientation, props.turn, props.check, props.lastMove, props.movable, props.dests]);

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
