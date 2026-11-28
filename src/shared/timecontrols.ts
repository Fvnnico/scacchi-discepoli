export interface TimeControl {
  id: string;
  label: string;
  initialMs: number | null;
  incrementMs: number;
}

export const TIME_CONTROLS: readonly TimeControl[] = [
  { id: 'none', label: 'Senza tempo', initialMs: null, incrementMs: 0 },
  { id: '3+2', label: '3+2', initialMs: 3 * 60_000, incrementMs: 2_000 },
  { id: '5+3', label: '5+3', initialMs: 5 * 60_000, incrementMs: 3_000 },
  { id: '10+0', label: '10+0', initialMs: 10 * 60_000, incrementMs: 0 },
  { id: '15+10', label: '15+10', initialMs: 15 * 60_000, incrementMs: 10_000 },
];

export const getTimeControl = (id: unknown): TimeControl | undefined =>
  TIME_CONTROLS.find((tc) => tc.id === id);
