import { useMemo, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import type { AbilityId } from '../shared/discepoli-types.ts';
import { navigate } from './app.tsx';
import { CodexButton } from './codex.tsx';
import { characterArtUrl } from './pieceIdentity.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

export type Difficulty = 'facile' | 'media' | 'difficile';

interface AbilityGuide {
  id: AbilityId;
  difficulty: Difficulty;
  activation: string;
  tip: string;
}

export const ABILITY_GUIDES: readonly AbilityGuide[] = [
  {
    id: 'purga-purga',
    difficulty: 'media',
    activation: '1 colonna',
    tip: 'Apriti una colonna per le Torri, ma controlla di non esporre il tuo Re.',
  },
  {
    id: 'colpo-di-stato',
    difficulty: 'media',
    activation: '1 pezzo tuo',
    tip: 'Perfetta per fuggire da un attacco: il Re può scambiarsi anche con un pedone, se il pedone non finisce in 1ª/8ª traversa.',
  },
  {
    id: 'fuori-dai-piedi',
    difficulty: 'facile',
    activation: 'Immediata',
    tip: 'Avvicina la Donna ai pezzi nemici incastrati: chi non ha spazio per arretrare viene eliminato.',
  },
  {
    id: 'raggio-di-pippo',
    difficulty: 'facile',
    activation: 'Immediata',
    tip: 'Massimo valore quando la Donna guarda più colonne e diagonali piene di pedoni avversari.',
  },
  {
    id: 'manda-la-mappa',
    difficulty: 'difficile',
    activation: '1 bersaglio',
    tip: 'Cerca infiltrazioni in 7ª/8ª traversa scavalcando un pezzo che blocca la colonna.',
  },
  {
    id: 'cannonata',
    difficulty: 'difficile',
    activation: '1 bersaglio',
    tip: 'Stile cannone: allinea un solo pezzo-schermo tra la tua Torre e un pedone chiave, per esempio quello che blocca il tuo pedone passato.',
  },
  {
    id: 'al-patibolo',
    difficulty: 'facile',
    activation: '1 bersaglio',
    tip: 'Accosta la Torre a un pezzo avversario (non Re né Donna) per eliminarlo senza perdere tempo.',
  },
  {
    id: 'degradazione',
    difficulty: 'media',
    activation: '1 bersaglio',
    tip: 'Trasforma in un semplice Pedone un Cavallo o Alfiere attivo entro 2 case dalla tua Torre.',
  },
  {
    id: 'comunicato-in-maiuscolo',
    difficulty: 'facile',
    activation: 'Immediata',
    tip: 'Apri le diagonali dei tuoi Alfieri: ogni pedone avversario che vedono sparisce, anche due o tre con la coppia degli Alfieri.',
  },
  {
    id: 'cambio-di-colore',
    difficulty: 'media',
    activation: '1 casa',
    tip: 'Porta l’Alfiere sull’altro colore di case, anche mangiando un pezzo che gli sta accanto in orizzontale o verticale.',
  },
  {
    id: 'governo-fantoccio',
    difficulty: 'difficile',
    activation: '2 pezzi tuoi',
    tip: 'Scambia due tuoi pezzi vicini (al massimo 2 case) per aprire una linea o portare la Donna su una casa d’attacco.',
  },
  {
    id: 'elezioni-anticipate',
    difficulty: 'media',
    activation: '1 pedone in 5ª/6ª',
    tip: 'Spinta a sorpresa: promuovi un pedone in 5ª o 6ª traversa prima che l’avversario riesca a bloccarlo.',
  },
  {
    id: 'ban-evasion',
    difficulty: 'difficile',
    activation: 'Doppio salto',
    tip: 'Calcola due salti di Cavallo di fila: il primo su casa vuota, il secondo può catturare solo un pedone e non può dare scacco: usalo per forchette e infiltrazioni.',
  },
  {
    id: 'alt-account',
    difficulty: 'difficile',
    activation: '2 cavalli',
    tip: 'Infila il tuo Cavallo nel campo nemico scambiandolo con un Cavallo avversario ben piazzato.',
  },
  {
    id: 'ronin',
    difficulty: 'facile',
    activation: '1 casa',
    tip: 'Tienila in mano dopo uno scambio pesante per riportare in campo il tuo pezzo migliore.',
  },
  {
    id: 'ricomincia-da-capo',
    difficulty: 'media',
    activation: '1 pezzo avversario',
    tip: 'Rispedisci a casa un Cavallo, Alfiere o Torre nemico che sta attaccando: perde tutti i tempi spesi per svilupparlo.',
  },
  {
    id: 'rivolta',
    difficulty: 'facile',
    activation: '1–3 pedoni',
    tip: 'Spingi più pedoni insieme per travolgere il centro o correre verso la promozione.',
  },
  {
    id: 'linciaggio',
    difficulty: 'media',
    activation: '1 bersaglio',
    tip: 'Avanza un pedone accanto a un pezzo nemico non difeso per catturarlo lateralmente a sorpresa.',
  },
];

const DIFF_META: Record<Difficulty, { label: string; dots: number; desc: string }> = {
  facile: { label: 'Facile', dots: 1, desc: 'Effetto immediato o diretto, ottima anche alle prime partite.' },
  media: { label: 'Media', dots: 2, desc: 'Richiede un po’ di preparazione o la scelta del bersaglio giusto.' },
  difficile: { label: 'Difficile', dots: 3, desc: 'Richiede calcolo di linee, schermi o combinazioni tattiche.' },
};

const ROLE_FILTERS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'tutti', label: 'Tutti i pezzi' },
  { id: 'king', label: 'Re (Fresh)' },
  { id: 'queen', label: 'Donna (Pippo)' },
  { id: 'rook', label: 'Torri (Deso / Jodus)' },
  { id: 'bishop', label: 'Alfieri (Crista / Living)' },
  { id: 'knight', label: 'Cavalli (Vnder / Looping)' },
  { id: 'pawn', label: 'Pedoni (Discepolo)' },
];

export const AbilitiesPage = () => {
  const [diffFilter, setDiffFilter] = useState<'tutte' | Difficulty>('tutte');
  const [roleFilter, setRoleFilter] = useState<string>('tutti');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    return ABILITY_GUIDES.map((guide) => {
      const mod = ABILITIES[guide.id];
      const char = mod ? CHARACTERS[mod.characterId] : undefined;
      const charName = char
        ? char.nameByColor
          ? `${char.nameByColor.white} / ${char.nameByColor.black}`
          : char.name
        : '';
      const role = char?.role ?? 'pawn';
      const roleName = NOME_RUOLO[role] ?? role;
      return {
        ...guide,
        name: NOME_ABILITA[guide.id] ?? guide.id,
        text: mod?.text ?? '',
        charName,
        role,
        roleName,
        portraitUrl: char ? characterArtUrl('white', char.role, char.pair) : '',
        iconUrl: `/cards/abilita/${guide.id}.svg`,
      };
    });
  }, []);

  const counts = useMemo(
    () => ({
      facile: items.filter((i) => i.difficulty === 'facile').length,
      media: items.filter((i) => i.difficulty === 'media').length,
      difficile: items.filter((i) => i.difficulty === 'difficile').length,
    }),
    [items],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (diffFilter !== 'tutte' && item.difficulty !== diffFilter) return false;
      if (roleFilter !== 'tutti' && item.role !== roleFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.charName.toLowerCase().includes(q) ||
        item.roleName.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        item.tip.toLowerCase().includes(q)
      );
    });
  }, [items, diffFilter, roleFilter, query]);

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" type="button" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark">
          Scacchi dei <span class="accent">Discepoli</span>
        </span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" type="button" onClick={() => navigate('/tutorial')}>
            Tutorial
          </button>
          <button class="ghost" type="button" onClick={() => navigate('/gioca')}>
            Gioca
          </button>
          <button class="ghost" type="button" onClick={() => navigate('/enigma')}>
            Enigma
          </button>
          <button class="ghost" type="button" onClick={() => navigate('/profilo')}>
            Profilo
          </button>
          <button class="ghost" type="button" onClick={() => navigate('/lobby')}>
            Stanze aperte
          </button>
        </div>
      </header>

      <main class="abilities-page">
        <section class="abilities-hero card">
          <div class="abilities-hero-head">
            <div>
              <span class="puzzle-kicker">Guida alle carte · 18 poteri</span>
              <h1>Tutte le Abilità dei Discepoli</h1>
              <p class="hint">
                Ogni personaggio porta due abilità: una classica e una alternativa. Controlla la difficoltà d’uso,
                il tipo di bersaglio e il consiglio tattico prima della bozza.
              </p>
            </div>
            <button class="btn btn-primary" type="button" onClick={() => navigate('/gioca')}>
              Prova in partita
            </button>
          </div>

          <div class="diff-legend">
            {(['facile', 'media', 'difficile'] as const).map((level) => (
              <div class={`diff-legend-item is-${level}`} key={level}>
                <span class={`diff-badge is-${level}`}>
                  {DIFF_META[level].label} · {counts[level]}
                </span>
                <span class="hint">{DIFF_META[level].desc}</span>
              </div>
            ))}
          </div>

          <div class="abilities-filters">
            <div class="abilities-filter-group" role="group" aria-label="Filtra per difficoltà">
              <button
                type="button"
                class={diffFilter === 'tutte' ? 'chip is-on' : 'chip'}
                onClick={() => setDiffFilter('tutte')}
              >
                Tutte ({items.length})
              </button>
              {(['facile', 'media', 'difficile'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  class={diffFilter === level ? `chip is-on is-diff-${level}` : 'chip'}
                  onClick={() => setDiffFilter(level)}
                >
                  {DIFF_META[level].label} ({counts[level]})
                </button>
              ))}
            </div>

            <div class="abilities-filter-row">
              <select
                class="input abilities-select"
                aria-label="Filtra per pezzo"
                value={roleFilter}
                onChange={(event) => setRoleFilter((event.target as HTMLSelectElement).value)}
              >
                {ROLE_FILTERS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="search"
                class="input abilities-search"
                placeholder="Cerca abilità, personaggio o effetto…"
                value={query}
                onInput={(event) => setQuery((event.target as HTMLInputElement).value)}
              />
            </div>
          </div>
        </section>

        {filtered.length === 0 ? (
          <div class="card abilities-empty">
            <p>Nessuna abilità corrisponde ai filtri attuali.</p>
            <button
              type="button"
              class="btn btn-dark"
              onClick={() => {
                setDiffFilter('tutte');
                setRoleFilter('tutti');
                setQuery('');
              }}
            >
              Azzera filtri
            </button>
          </div>
        ) : (
          <section class="abilities-grid" aria-label="Elenco delle abilità">
            {filtered.map((item) => {
              const meta = DIFF_META[item.difficulty];
              return (
                <article class={`card ability-catalog-card is-${item.difficulty}`} key={item.id}>
                  <div class="ability-catalog-top">
                    <div class="ability-catalog-icons">
                      <img class="ability-catalog-svg" src={item.iconUrl} alt="" width="48" height="48" loading="lazy" />
                      {item.portraitUrl ? (
                        <img
                          class="ability-catalog-piece"
                          src={item.portraitUrl}
                          alt={item.charName}
                          width="32"
                          height="32"
                          loading="lazy"
                        />
                      ) : null}
                    </div>
                    <div class="ability-catalog-title">
                      <h2>{item.name}</h2>
                      <p class="ability-catalog-char">
                        {item.charName} · <span>{item.roleName}</span>
                      </p>
                    </div>
                    <div class={`diff-badge is-${item.difficulty}`} title={`Difficoltà d'uso: ${meta.label}`}>
                      <span class="diff-dots" aria-hidden="true">
                        {[1, 2, 3].map((n) => (
                          <span key={n} class={n <= meta.dots ? 'diff-dot is-filled' : 'diff-dot'} />
                        ))}
                      </span>
                      <span>{meta.label}</span>
                    </div>
                  </div>

                  <p class="ability-catalog-text">{item.text}</p>

                  <div class="ability-catalog-footer">
                    <span class="ability-activation-tag">{item.activation}</span>
                    <p class="ability-catalog-tip">
                      <strong>Consiglio:</strong> {item.tip}
                    </p>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
};
