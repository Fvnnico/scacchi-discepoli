import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { DrawShape } from 'chessground/draw';
import type { Dests, Key } from 'chessground/types';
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
  onMove(from: string, to: string): void;
}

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
    api.current?.setAutoShapes(shapes);
  }, [props.highlightSquares]);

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

  return (
    <div
      class={`board theme-${props.theme.pieceSet}`}
      ref={host}
      style={{ '--board-light': props.theme.board.light, '--board-dark': props.theme.board.dark } as Record<string, string>}
    />
  );
};
