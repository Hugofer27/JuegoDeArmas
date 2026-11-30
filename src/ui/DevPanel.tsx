import { useState } from 'react';
import {
  CARDS,
  devGiveCard,
  devSetHp,
  devSetWeapon,
  devApplyStatus,
  getCardDef,
  WEAPON_DIE,
  type GameState,
  type PlayerId,
  type WeaponId,
} from '../engine';
import { cardName, cardTypeLabel, useT, weaponName } from './i18n';

export function DevPanel({
  s,
  viewer,
  setState,
  undo,
  canUndo,
  reveal,
  setReveal,
}: {
  s: GameState;
  viewer: PlayerId;
  setState: (s: GameState) => void;
  undo: () => void;
  canUndo: boolean;
  reveal: boolean;
  setReveal: (v: boolean) => void;
}) {
  const { lang, t } = useT();
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState<PlayerId>(viewer);
  const [card, setCard] = useState(CARDS[0].id);
  const [hp, setHp] = useState(10);
  const [weapon, setWeapon] = useState<string>('espada');

  if (!open)
    return (
      <div className="dev dev--closed">
        <button className="btn btn--small" onClick={() => setOpen(true)}>
          {t.dev}
        </button>
        <button className="btn btn--small" onClick={undo} disabled={!canUndo} title={t.undoTitle}>
          {t.undo}
        </button>
      </div>
    );

  const types = [...new Set(CARDS.map((c) => c.type))];
  return (
    <div className="dev">
      <div className="dev__head">
        <b>{t.devTitle}</b>
        <button className="btn btn--small" onClick={() => setOpen(false)}>
          {t.close}
        </button>
      </div>
      <label>
        {t.player}
        <select value={pid} onChange={(e) => setPid(Number(e.target.value))}>
          {s.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <div className="dev__row">
        <select value={card} onChange={(e) => setCard(e.target.value)}>
          {types.map((type) => (
            <optgroup key={type} label={cardTypeLabel(type, lang)}>
              {CARDS.filter((c) => c.type === type).map((c) => (
                <option key={c.id} value={c.id}>
                  {cardName(c.id, lang)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button className="btn btn--small" onClick={() => setState(devGiveCard(s, pid, card))}>
          {t.giveCard}
        </button>
      </div>
      {['maldicion', 'bendicion'].includes(getCardDef(card).type) && (
        <button className="btn btn--small" onClick={() => setState(devApplyStatus(s, pid, card))}>
          {t.applyEffect}
        </button>
      )}
      <div className="dev__row">
        <input type="number" value={hp} onChange={(e) => setHp(Number(e.target.value))} />
        <button className="btn btn--small" onClick={() => setState(devSetHp(s, pid, hp))}>
          {t.setHp}
        </button>
      </div>
      <div className="dev__row">
        <select value={weapon} onChange={(e) => setWeapon(e.target.value)}>
          <option value="">{weaponName(null, lang)}</option>
          {WEAPON_DIE.map((w) => (
            <option key={w} value={w}>
              {weaponName(w, lang)}
            </option>
          ))}
        </select>
        <button
          className="btn btn--small"
          onClick={() => setState(devSetWeapon(s, pid, (weapon || null) as WeaponId | null))}
        >
          {t.giveWeapon}
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
        {t.revealHands}
      </label>
      <div className="dev__row">
        <button className="btn btn--small" onClick={undo} disabled={!canUndo}>
          {t.undo}
        </button>
        <span className="dev__seed">{t.seedLabel(s.options.seed)}</span>
      </div>
    </div>
  );
}
