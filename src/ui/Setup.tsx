import { useState, type CSSProperties } from 'react';
import pkg from '../../package.json';
import type { GameSetup } from '../engine';
import { audio } from './audio/audio';
import { characterOf, SEAT_COLORS } from './components';
import { Sprite } from './pixel/Sprite';
import { countDeckTotal, defaultCounts, setActiveDeck, useDecks } from './decks';
import { LangToggle, useT } from './i18n';
import { updateSettings, useSettings } from './settings';

export interface MatchConfig {
  id: number;
  setup: GameSetup;
  dev: boolean;
}

interface SeatForm {
  name: string;
  isBot: boolean;
}

const STORAGE_KEY = 'armas.setup.v2';

function defaultSeats(): SeatForm[] {
  return [{ name: 'Hugo', isBot: false }, ...Array.from({ length: 5 }, (_, i) => ({ name: `Bot ${i + 2}`, isBot: true }))];
}

function load(): { count: number; seats: SeatForm[]; dev: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* sin datos guardados */
  }
  return { count: 4, seats: defaultSeats(), dev: true };
}

export function Setup({
  onStart,
  onOnline,
  onGallery,
  onCompendium,
}: {
  onStart: (c: MatchConfig) => void;
  onOnline: (hostName: string, dev: boolean, deckCounts?: Record<string, number>) => void;
  onGallery: () => void;
  onCompendium: () => void;
}) {
  const saved = load();
  const settings = useSettings();
  const { t } = useT();
  const deckStore = useDecks();
  const [count, setCount] = useState(saved.count);
  const [seats, setSeats] = useState<SeatForm[]>(saved.seats);
  const [dev, setDev] = useState(saved.dev);
  const [seed, setSeed] = useState('');

  const activeDeck = deckStore.decks.find((d) => d.id === deckStore.activeId) ?? null;
  const standardTotal = countDeckTotal(defaultCounts());
  const deckTotal = activeDeck ? countDeckTotal(activeDeck.counts) : standardTotal;
  const deckTooSmall = deckTotal < count * 5;

  const tap = () => {
    audio.unlock();
    audio.play('click');
  };
  const update = (i: number, patch: Partial<SeatForm>) => setSeats((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const start = () => {
    if (deckTooSmall) return;
    audio.unlock();
    audio.play('turnYou');
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ count, seats, dev }));
    const players = seats.slice(0, count).map((s, i) => ({ name: s.name.trim() || t.playerDefault(i + 1), isBot: s.isBot }));
    onStart({
      id: Date.now(),
      setup: { players, seed: seed.trim() ? Number(seed) : undefined, shuffleSeats: true, deckCounts: activeDeck?.counts },
      dev,
    });
  };

  return (
    <div className="setup">
      <div className="setup__panel">
        <div className="setup__lang">
          <LangToggle />
        </div>
        <div className="logo">
          <Sprite name="hacha" scale={5} className="logo__l" />
          <div>
            <h1 className="title">{t.gameTitle}</h1>
            <div className="title__sub">{t.gameSub}</div>
          </div>
          <Sprite name="espada" scale={5} className="logo__r" />
        </div>
        <p className="setup__sub">{t.setupSub}</p>

        <div className="setup__field">
          <span className="setup__label">{t.fighters}</span>
          <div className="seg">
            {[2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                className={n === count ? 'is-on' : ''}
                onClick={() => {
                  tap();
                  setCount(n);
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="setup__seats">
          {seats.slice(0, count).map((s, i) => (
            <div key={i} className="setup__seat" style={{ '--seat': SEAT_COLORS[i] } as CSSProperties}>
              <Sprite name={characterOf(i)} scale={3} className="idle" />
              <input value={s.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={14} aria-label={t.seatNameAria(i + 1)} />
              <div className="seg seg--small">
                <button
                  className={!s.isBot ? 'is-on' : ''}
                  onClick={() => {
                    tap();
                    update(i, { isBot: false });
                  }}
                >
                  {t.human}
                </button>
                <button
                  className={s.isBot ? 'is-on' : ''}
                  onClick={() => {
                    tap();
                    update(i, { isBot: true });
                  }}
                >
                  {t.bot}
                </button>
              </div>
            </div>
          ))}
        </div>
        <p className="setup__hint">{t.setupHint}</p>

        <div className="setup__field">
          <span className="setup__label">{t.deck}</span>
          <div className="setup__deck">
            <select
              className="setup__select"
              value={deckStore.activeId ?? ''}
              onChange={(e) => {
                tap();
                setActiveDeck(e.target.value || null);
              }}
              aria-label={t.deckAria}
            >
              <option value="">
                {t.standard} ({standardTotal} {t.cards(standardTotal)})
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
            <button
              className="btn btn--small"
              onClick={() => {
                tap();
                onCompendium();
              }}
            >
              {t.customize}
            </button>
          </div>
        </div>
        {deckTooSmall && <p className="setup__warn">{t.deckTooSmall(deckTotal, count * 5, count)}</p>}

        <div className="setup__field">
          <span className="setup__label">{t.pace}</span>
          <div className="seg">
            <button
              className={settings.speed === 'cine' ? 'is-on' : ''}
              onClick={() => {
                tap();
                updateSettings({ speed: 'cine' });
              }}
            >
              <Sprite name="cine" scale={2} /> {t.cinematic}
            </button>
            <button
              className={settings.speed === 'rapido' ? 'is-on' : ''}
              onClick={() => {
                tap();
                updateSettings({ speed: 'rapido' });
              }}
            >
              <Sprite name="rayo" scale={2} /> {t.fast}
            </button>
          </div>
        </div>

        <div className="setup__row">
          <label className="check">
            <input type="checkbox" checked={dev} onChange={(e) => setDev(e.target.checked)} />
            {t.devMode}
          </label>
          <input
            className="setup__seed"
            placeholder={t.seedPlaceholder}
            value={seed}
            onChange={(e) => setSeed(e.target.value.replace(/\D/g, ''))}
            aria-label={t.seedAria}
          />
        </div>

        <div className="setup__go">
          <div className="setup__modes">
            <button className="btn btn--big btn--gold" onClick={start} disabled={deckTooSmall}>
              {t.playLocal}
              <small>{t.playLocalSub}</small>
            </button>
            <button
              className="btn btn--big"
              disabled={deckTooSmall}
              onClick={() => {
                tap();
                localStorage.setItem(STORAGE_KEY, JSON.stringify({ count, seats, dev }));
                onOnline(seats[0].name.trim() || t.hostDefault, dev, activeDeck?.counts);
              }}
            >
              {t.playOnline}
              <small>{t.playOnlineSub}</small>
            </button>
          </div>
          <div className="setup__links">
            <button
              className="btn btn--small"
              onClick={() => {
                tap();
                onCompendium();
              }}
            >
              {t.compendium}
            </button>
            <button
              className="btn btn--small"
              onClick={() => {
                tap();
                onGallery();
              }}
            >
              {t.viewArt}
            </button>
          </div>
        </div>
      </div>
      <div className="setup__version" aria-label={`v${pkg.version}`}>
        v{pkg.version}
      </div>
    </div>
  );
}
