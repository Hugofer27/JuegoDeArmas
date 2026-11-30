// Compendio de cartas: todas las cartas y armas con su % de victorias estimado.
// Los números salen de src/data/card-stats.json (se regeneran con `npm run stats`).

import { useMemo, useState } from 'react';
import { CARDS, WEAPON_DIE, PUNOS, weaponDef, type CardType, type WeaponId } from '../engine';
import stats from '../data/card-stats.json';
import { audio } from './audio/audio';
import { CardView } from './components';
import { countDeckTotal, defaultCounts, deleteCustomDeck, saveCustomDeck, setActiveDeck, useDecks } from './decks';
import { cardName, cardTypeLabel, LangToggle, useT, weaponName, weaponText } from './i18n';
import { Sprite } from './pixel/Sprite';

interface Stat {
  uses: number;
  winRate: number | null;
  expected: number | null;
  playsPerGame: number;
}

const CARD_STATS = stats.cards as Record<string, Stat>;
const WEAPON_STATS = stats.weapons as Record<string, number>;

/** Lo que una carta supera al azar, en promedio entre todas las cartas (sesgo de supervivencia). */
const AVG_LIFT = (() => {
  const lifts = Object.values(CARD_STATS)
    .filter((s) => s.winRate !== null && s.expected !== null)
    .map((s) => s.winRate! - s.expected!);
  return lifts.length ? lifts.reduce((a, b) => a + b, 0) / lifts.length : 0;
})();

/** Puntos sobre (o bajo) la carta promedio. null = sin datos. */
function relOf(id: string): number | null {
  const s = CARD_STATS[id];
  if (!s || s.winRate === null || s.expected === null) return null;
  return (s.winRate - s.expected - AVG_LIFT) * 100;
}

const pct = (x: number) => `${Math.round(x * 100)}\u00a0%`; // espacio fijo: el % no se separa del número
const TYPES = [...new Set(CARDS.map((c) => c.type))] as CardType[];

function StatPlate({ id, copies }: { id: string; copies: number }) {
  const { t } = useT();
  const st = CARD_STATS[id];
  const rel = relOf(id);
  if (!st || rel === null || st.winRate === null) {
    return (
      <div className="stat stat--none">
        {t.noStatsYet}
        <code>npm run stats</code>.
      </div>
    );
  }
  const tone = rel > 3 ? 'up' : rel < -3 ? 'down' : 'even';
  return (
    <div className={`stat stat--${tone}`}>
      <div className="stat__main">
        <b>{pct(st.winRate)}</b>
        <span>{t.winRateOf}</span>
      </div>
      <div className="stat__bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, st.winRate * 100)}%` }} />
        <i style={{ left: `${(st.expected ?? 0) * 100}%` }} />
      </div>
      <div className="stat__rel">
        {rel >= 0 ? '+' : ''}
        {rel.toFixed(1)} {t.vsAvgCard}
      </div>
      <div className="stat__meta">{t.inDeckPlayed(copies, st.playsPerGame.toFixed(1))}</div>
    </div>
  );
}

export function Compendium({ onBack }: { onBack: () => void }) {
  const { lang, t } = useT();
  const [filter, setFilter] = useState<'todas' | CardType>('todas');
  const [sort, setSort] = useState<'tipo' | 'victorias'>('tipo');
  const deckStore = useDecks();

  const initialDeck = deckStore.decks.find((d) => d.id === deckStore.activeId) ?? null;
  const [editingId, setEditingId] = useState<string | null>(initialDeck?.id ?? null);
  const [deckName, setDeckName] = useState(initialDeck?.name ?? '');
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    initialDeck ? { ...defaultCounts(), ...initialDeck.counts } : defaultCounts(),
  );
  const [notice, setNotice] = useState<string | null>(null);

  const selectDeck = (id: string | null) => {
    setNotice(null);
    if (!id) {
      setEditingId(null);
      setDeckName('');
      setCounts(defaultCounts());
      return;
    }
    const found = deckStore.decks.find((d) => d.id === id);
    if (!found) return;
    setEditingId(found.id);
    setDeckName(found.name);
    setCounts({ ...defaultCounts(), ...found.counts });
  };

  const changeQty = (cardId: string, delta: number) => {
    audio.play('click');
    setNotice(null);
    setCounts((prev) => ({
      ...prev,
      [cardId]: Math.max(0, Math.min(20, (prev[cardId] ?? 0) + delta)),
    }));
  };

  const handleSave = () => {
    audio.play('click');
    const id = editingId ?? `deck_${Date.now()}`;
    const name = deckName.trim() || t.defaultDeckPrefix(deckStore.decks.length + 1);
    const saved = saveCustomDeck({ id, name, counts }, true);
    setEditingId(saved.id);
    setDeckName(saved.name);
    setNotice(t.savedDeckNotice(saved.name));
  };

  const handleNew = () => {
    audio.play('click');
    setEditingId(null);
    setDeckName(t.defaultDeckPrefix(deckStore.decks.length + 1));
    setCounts(defaultCounts());
    setNotice(t.newDeckNotice);
  };

  const handleDelete = () => {
    if (!editingId) return;
    audio.play('click');
    deleteCustomDeck(editingId);
    setEditingId(null);
    setDeckName('');
    setCounts(defaultCounts());
    setNotice(t.deletedDeckNotice);
  };

  const handleCopy = async () => {
    audio.play('click');
    const payload = JSON.stringify({
      name: deckName.trim() || (editingId ? t.customDeckFallback : t.standard),
      counts,
    });
    try {
      await navigator.clipboard.writeText(payload);
      setNotice(t.copiedDeckNotice);
    } catch {
      window.prompt(t.copyTextPrompt, payload);
    }
  };

  const ranked = useMemo(
    () => CARDS.filter((c) => relOf(c.id) !== null).sort((a, b) => relOf(b.id)! - relOf(a.id)!),
    [],
  );
  const strongest = ranked.slice(0, 3).map((c) => cardName(c.id, lang));
  const weakest = ranked.slice(-3).reverse().map((c) => cardName(c.id, lang));

  const list = useMemo(() => {
    const cards = CARDS.filter((c) => filter === 'todas' || c.type === filter);
    if (sort === 'victorias') return [...cards].sort((a, b) => (relOf(b.id) ?? -99) - (relOf(a.id) ?? -99));
    return cards;
  }, [filter, sort]);

  const tap = (fn: () => void) => () => {
    audio.play('click');
    fn();
  };
  const deckSize = countDeckTotal(counts);
  const stdTotal = countDeckTotal(defaultCounts());
  const isActive = editingId === deckStore.activeId;

  return (
    <div className="gallery compendium">
      <div className="gallery__head">
        <button className="btn btn--small" onClick={tap(onBack)}>
          {t.back}
        </button>
        <h2>{t.compendiumTitle}</h2>
        <p>{t.compendiumSub(CARDS.length, deckSize, stats.games, stats.generated)}</p>
        <div className="gallery__lang">
          <LangToggle />
        </div>
      </div>

      <p className="compendium__note">
        <b>{t.compendiumNoteA}</b>
        {t.compendiumNoteB}
        <b>{t.compendiumNoteC}</b>.
      </p>
      {ranked.length > 0 && (
        <div className="compendium__summary">
          <span className="stat--up">
            {t.strongest}: {strongest.join(', ')}
          </span>
          <span className="stat--down">
            {t.weakest}: {weakest.join(', ')}
          </span>
        </div>
      )}

      <h3 className="gallery__h">{t.weaponsHeading}</h3>
      <div className="compendium__weapons">
        {[PUNOS.id, ...WEAPON_DIE].map((id) => {
          const wId: WeaponId | null = id === 'punos' ? null : (id as WeaponId);
          const w = weaponDef(wId);
          return (
            <div key={id} className="wcard">
              <Sprite name={id} scale={4} />
              <div className="wcard__body">
                <div className="wcard__name">
                  {weaponName(wId, lang)} <span>{w.near}/{w.far}</span>
                </div>
                <div className="wcard__text">{weaponText(wId, lang)}</div>
                <div className="wcard__stat">{t.winnerHadWeapon(pct(WEAPON_STATS[id] ?? 0))}</div>
              </div>
            </div>
          );
        })}
      </div>

      <section className="deckbar" aria-label={t.customize}>
        <div className="deckbar__row">
          <label className="deckbar__label">
            {t.deckLabel}
            <select
              className="setup__select"
              value={editingId ?? ''}
              onChange={(e) => {
                audio.play('click');
                selectDeck(e.target.value || null);
              }}
            >
              <option value="">
                {t.standard} ({stdTotal} {t.cards(stdTotal)})
              </option>
              {deckStore.decks.map((d) => {
                const n = countDeckTotal(d.counts);
                return (
                  <option key={d.id} value={d.id}>
                    {d.name} ({n} {t.cards(n)})
                  </option>
                );
              })}
            </select>
          </label>
          <input
            className="deckbar__name"
            placeholder={t.deckNamePlaceholder}
            value={deckName}
            maxLength={28}
            onChange={(e) => setDeckName(e.target.value)}
            aria-label={t.deckNameAria}
          />
          <button className="btn btn--small btn--gold" onClick={handleSave} disabled={deckSize < 10}>
            {editingId ? t.saveChanges : t.saveAsNew}
          </button>
          <button className="btn btn--small" onClick={handleNew}>
            {t.newDeck}
          </button>
          <button className="btn btn--small" onClick={handleCopy}>
            {t.copyDeck}
          </button>
          <button
            className="btn btn--small"
            onClick={tap(() => {
              setCounts(defaultCounts());
              setNotice(t.resetDeckNotice);
            })}
          >
            {t.reset}
          </button>
          {editingId && (
            <button className="btn btn--small btn--danger" onClick={handleDelete}>
              {t.delete}
            </button>
          )}
          {!isActive && (
            <button
              className="btn btn--small"
              onClick={tap(() => {
                setActiveDeck(editingId);
                setNotice(editingId ? t.activatedCustomNotice : t.activatedStdNotice);
              })}
            >
              {t.useToPlay}
            </button>
          )}
        </div>
        <div className="deckbar__info">
          <span>
            <b>{t.total}</b> {deckSize} {t.cards(deckSize)}
            {deckSize < 10 && t.minCards}
          </span>
          {isActive && <span className="deckbar__active">{t.activeToPlay}</span>}
          {notice && <span className="deckbar__notice">{notice}</span>}
        </div>
      </section>

      <div className="compendium__controls">
        <div className="seg seg--scroll" role="group" aria-label={t.filterAll}>
          <button className={filter === 'todas' ? 'is-on' : ''} onClick={tap(() => setFilter('todas'))}>
            {t.filterAll}
          </button>
          {TYPES.map((type) => (
            <button key={type} className={filter === type ? 'is-on' : ''} onClick={tap(() => setFilter(type))}>
              {cardTypeLabel(type, lang)}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label={t.sortByType}>
          <button className={sort === 'tipo' ? 'is-on' : ''} onClick={tap(() => setSort('tipo'))}>
            {t.sortByType}
          </button>
          <button className={sort === 'victorias' ? 'is-on' : ''} onClick={tap(() => setSort('victorias'))}>
            {t.sortByWins}
          </button>
        </div>
      </div>

      <div className="compendium__grid">
        {list.map((c) => {
          const qty = counts[c.id] ?? 0;
          const label = cardName(c.id, lang);
          return (
            <figure key={c.id} className={`entry${qty === 0 ? ' entry--off' : ''}`}>
              <figcaption className="entry__title">
                {label} — {qty} {t.cards(qty)}
              </figcaption>
              <div className="entry__qty" role="group" aria-label={label}>
                <button
                  className="btn btn--small"
                  onClick={() => changeQty(c.id, -1)}
                  disabled={qty <= 0}
                  aria-label={`- ${label}`}
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  className="btn btn--small"
                  onClick={() => changeQty(c.id, 1)}
                  disabled={qty >= 20}
                  aria-label={`+ ${label}`}
                >
                  +
                </button>
              </div>
              <CardView defId={c.id} />
              <StatPlate id={c.id} copies={qty} />
            </figure>
          );
        })}
      </div>
    </div>
  );
}
