import { classic } from './classic.ts';
import type { Variant } from './variant.ts';

export interface VariantInfo {
  id: string;
  name: string;
  available: boolean;
  note?: string;
}

/** Elenco mostrato nella home. Una variante nuova si aggiunge qui e in implementations. */
export const VARIANTS: readonly VariantInfo[] = [
  { id: 'classic', name: 'Classica', available: true },
  { id: 'discepoli', name: 'Discepoli', available: false, note: 'in arrivo' },
];

const implementations: Record<string, Variant> = { classic };

export const getVariant = (id: string): Variant | undefined =>
  Object.hasOwn(implementations, id) ? implementations[id] : undefined;
