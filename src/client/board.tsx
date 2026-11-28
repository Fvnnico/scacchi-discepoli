import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Config } from 'chessground/config';
import type { Dests, Key } from 'chessground/types';
import { useEffect, useRef } from 'preact/hooks';
import type { Color } from '../shared/variant.ts';
import type { Theme } from '../shared/themes.ts';

export interface BoardProps {
  fen: string;
  orientation: Color;
  turn: Color;
  check: boolean;
  lastMove: [string, string] | null;
  dests: Map<string, string[]>;
  movable: boolean;
  theme: Theme;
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

  return (
    <div class="board" ref={host} style={{ '--board-light': props.theme.board.light, '--board-dark': props.theme.board.dark } as Record<string, string>} />
  );
};
