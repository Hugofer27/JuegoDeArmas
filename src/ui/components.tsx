// Piezas visuales en pixel art: cartas, corazones, asientos, cofre y registro.

import { useEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import {
  getCardDef,
  hasStatus,
  proximity,
  WEAPON_DIE,
  weaponDef,
  type CardInstance,
  type GameState,
  type Player,
  type PlayerId,
  type WeaponId,
} from '../engine';
import { cardEffect, cardName, cardText, cardTypeLabel, proxLabel, translateLog, useT, weaponName, weaponText } from './i18n';
import { Sprite } from './pixel/Sprite';
import { CHARACTERS } from './pixel/sprites';

export const SEAT_COLORS = ['#e04848', '#3f7fd8', '#3aa457', '#f2c94c', '#b588ee', '#ee8a3a'];
export const characterOf = (pid: PlayerId) => CHARACTERS[pid % CHARACTERS.length];

// ------------------------------------------------------------------ carta

export type CardLook = 'playable' | 'disabled' | 'selected' | 'defend' | 'discard' | undefined;

export function CardView({ defId, look, onClick, onHover }: { defId: string; look?: CardLook; onClick?: () => void; onHover?: () => void }) {
  const { lang } = useT();
  const def = getCardDef(defId);
  const name = cardName(defId, lang);
  const typeLabel = cardTypeLabel(def.type, lang);
  const text = cardText(defId, lang);
  return (
    <div
      className={`card card--${def.type}${look ? ` card--${look}` : ''}`}
      onClick={onClick}
      onMouseEnter={onHover}
      title={`${name} (${typeLabel}): ${text}`}
    >
      <div className="card__name">{name}</div>
      <div className="card__art">
        <Sprite name={def.id} scale={4} />
      </div>
      <div className="card__type">{typeLabel}</div>
      <div className="card__text">{text}</div>
    </div>
  );
}

// ------------------------------------------------------------------ vida, armadura, arma, estados

export function Hearts({ hp, base, scale = 2, compact = false }: { hp: number; base: number; scale?: number; compact?: boolean }) {
  const { t } = useT();
  const shown = Math.max(0, hp);
  const total = Math.min(15, Math.max(base, shown));
  if (compact) {
    return (
      <div className={`hearts hearts--compact${shown <= 3 && shown > 0 ? ' hearts--danger' : ''}`} title={`${shown} ${t.hpUnit}`}>
        <Sprite name={shown > base ? 'corazon_oro' : shown > 0 ? 'corazon' : 'corazon_vacio'} scale={scale} className="heart" />
        <span className="hearts__num">{shown}</span>
      </div>
    );
  }
  return (
    <div className={`hearts${shown <= 3 && shown > 0 ? ' hearts--danger' : ''}`} title={`${shown} ${t.hpUnit}`}>
      {Array.from({ length: total }, (_, i) => (
        <Sprite
          key={i}
          name={i < shown ? (i >= base ? 'corazon_oro' : 'corazon') : 'corazon_vacio'}
          scale={scale}
          className="heart"
          style={{ '--i': i } as CSSProperties}
        />
      ))}
      <span className="hearts__num">{shown > 15 ? `×${shown}` : shown}</span>
    </div>
  );
}

export function ArmorPips({ p, scale = 2, compact = false }: { p: Player; scale?: number; compact?: boolean }) {
  const { lang, t } = useT();
  if (!p.armor) return null;
  const { pa, max } = p.armor;
  const name = cardName(p.armor.card.defId, lang);
  return (
    <div className="pips" title={t.armorTitle(name, pa, max)}>
      {pa === 0 ? (
        <Sprite name="escudito_roto" scale={scale} />
      ) : compact || pa > 6 ? (
        <>
          <Sprite name="escudito" scale={scale} />
          <span className="pips__num">{compact ? pa : `×${pa}`}</span>
        </>
      ) : (
        Array.from({ length: pa }, (_, i) => <Sprite key={i} name="escudito" scale={scale} />)
      )}
    </div>
  );
}

export function WeaponChip({ weapon, big }: { weapon: WeaponId | null; big?: boolean }) {
  const { lang } = useT();
  const w = weaponDef(weapon);
  const name = weaponName(weapon, lang);
  const text = weaponText(weapon, lang);
  return (
    <span className={`weapon${weapon ? '' : ' weapon--none'}${big ? ' weapon--big' : ''}`} title={`${name}: ${text}`}>
      <Sprite name={w.id} scale={big ? 3 : 2} />
      <span className="weapon__name">{name}</span>
      <span className="weapon__dmg">
        {w.near}/{w.far}
      </span>
    </span>
  );
}

function StatusIcons({ cards, kind, scale = 2 }: { cards: CardInstance[]; kind: 'curse' | 'blessing'; scale?: number }) {
  const { lang } = useT();
  return (
    <div className={`statuses statuses--${kind}`}>
      {cards.map((c) => {
        const name = cardName(c.defId, lang);
        const text = cardText(c.defId, lang);
        return (
          <span key={c.uid} className={`status status--${kind}`} title={`${name}: ${text}`}>
            <Sprite name={c.defId} scale={scale} />
            <span className="status__name">{name}</span>
          </span>
        );
      })}
    </div>
  );
}

function EffectRow({ defId, kind }: { defId: string; kind: 'curse' | 'blessing' }) {
  const { lang } = useT();
  return (
    <div className={`effect effect--${kind}`}>
      <Sprite name={defId} scale={2} />
      <div className="effect__body">
        <div className="effect__name">{cardName(defId, lang)}</div>
        <div className="effect__text">{cardEffect(defId, lang)}</div>
      </div>
    </div>
  );
}

/** Lista de maldiciones o bendiciones con su descripción (tu tablero). */
function EffectList({ cards, kind, label }: { cards: CardInstance[]; kind: 'curse' | 'blessing'; label: string }) {
  const { t } = useT();
  return (
    <div className={`effects effects--${kind}`}>
      <div className="myboard__label">{label}</div>
      {cards.length === 0 && <div className="effects__empty">{t.none}</div>}
      {cards.map((c) => (
        <EffectRow key={c.uid} defId={c.defId} kind={kind} />
      ))}
    </div>
  );
}

export type TipSide = 'below' | 'left' | 'right';

/** Desglose de un rival al pasar el mouse (o al tocar en móvil): vida, armadura, arma, distancia y efectos activos. */
export function SeatDetails({
  s,
  p,
  viewer,
  side,
  modal = false,
  onClose,
}: {
  s: GameState;
  p: Player;
  viewer: PlayerId;
  side: TipSide;
  modal?: boolean;
  onClose?: () => void;
}) {
  const { lang, t } = useT();
  const w = weaponDef(p.weapon);
  const me = s.players[viewer];
  const mw = weaponDef(me.weapon);
  const prox = proximity(s, viewer, p.id);
  const yours = (prox === 'cercano' ? mw.near : mw.far) + (hasStatus(me, 'super_fuerte') ? 1 : 0);
  const theirs = (prox === 'cercano' ? w.near : w.far) + (hasStatus(p, 'super_fuerte') ? 1 : 0);
  const none = p.curses.length === 0 && p.blessings.length === 0 && !p.prostrated;
  const wName = weaponName(p.weapon, lang);
  const mwName = weaponName(me.weapon, lang);
  return (
    <div className={`details${modal ? ' details--modal' : ` details--${side}`}`} role={modal ? 'dialog' : 'tooltip'}>
      <div className="details__head">
        <Sprite name={characterOf(p.id)} scale={3} />
        <div className="details__head-info">
          <div className="details__name">{p.name}</div>
          <div className="details__sub">
            {prox === 'cercano' ? t.nearToYou : t.farFromYou} · {t.handCardsCount(p.hand.length)}
          </div>
        </div>
        {modal && onClose && (
          <button type="button" className="btn btn--small details__close" onClick={onClose}>
            ✕
          </button>
        )}
      </div>
      <dl className="details__grid">
        <dt>{t.hpLabel}</dt>
        <dd>
          {Math.max(0, p.hp)} {t.hpUnit}
          {p.armor && ` + ${p.armor.pa} ${t.apUnit} (${cardName(p.armor.card.defId, lang)})`}
        </dd>
        <dt>{t.weaponLabel}</dt>
        <dd>
          {wName} {w.near}/{w.far}. {weaponText(p.weapon, lang)}
        </dd>
        <dt>{t.duelLabel}</dt>
        <dd>{t.duelLine(mwName, yours, wName, theirs)}</dd>
      </dl>
      {p.prostrated && (
        <div className="effect effect--warn">
          <Sprite name="estrella" scale={2} />
          <div className="effect__body">
            <div className="effect__name">{t.prostrated}</div>
            <div className="effect__text">{t.prostratedDesc}</div>
          </div>
        </div>
      )}
      {p.curses.map((c) => (
        <EffectRow key={c.uid} defId={c.defId} kind="curse" />
      ))}
      {p.blessings.map((c) => (
        <EffectRow key={c.uid} defId={c.defId} kind="blessing" />
      ))}
      {none && <div className="details__none">{t.noStatuses}</div>}
    </div>
  );
}

function Dizzy() {
  const { t } = useT();
  return (
    <span className="dizzy" title={t.prostratedTitle}>
      <Sprite name="estrella" scale={2} />
      <Sprite name="estrella" scale={2} />
      <Sprite name="estrella" scale={2} />
    </span>
  );
}

// ------------------------------------------------------------------ asiento rival

export function Seat({
  s,
  p,
  viewer,
  style,
  targetable,
  picked,
  onClick,
  reveal,
  fxClass,
  anchorRef,
  tipSide,
  mobile = false,
}: {
  s: GameState;
  p: Player & { dying?: boolean };
  viewer: PlayerId;
  tipSide: TipSide;
  style?: CSSProperties;
  targetable: boolean;
  picked: boolean;
  onClick: () => void;
  reveal: boolean;
  fxClass: string;
  anchorRef: Ref<HTMLDivElement>;
  mobile?: boolean;
}) {
  const { lang, t } = useT();
  const active = s.turn.player === p.id && !s.result;
  const deciding = s.prompt?.player === p.id && !active;
  const prox = proximity(s, viewer, p.id);
  const cls = [
    'seat',
    mobile && 'seat--mobile',
    active && 'is-active',
    deciding && 'is-deciding',
    targetable && 'is-targetable',
    picked && 'is-picked',
    p.eliminated && 'is-dead',
    p.dying && 'is-dying',
    fxClass,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} style={{ ...style, '--seat': SEAT_COLORS[p.id] } as CSSProperties} onClick={onClick}>
      <div className="seat__figure" ref={anchorRef}>
        {p.eliminated ? (
          <Sprite name="lapida" scale={mobile ? 2 : 3} />
        ) : (
          <Sprite name={characterOf(p.id)} scale={mobile ? 2 : 3} className="idle" />
        )}
        {p.prostrated && !p.eliminated && <Dizzy />}
      </div>
      <div className="seat__body">
        <div className="seat__top">
          <span className="seat__name">{p.name}</span>
          {!p.eliminated && <span className={`prox prox--${prox}`}>{proxLabel(prox, lang)}</span>}
        </div>
        {!p.eliminated ? (
          <>
            <div className="seat__vitals">
              <Hearts hp={p.hp} base={s.options.startingHp} compact={mobile} />
              <ArmorPips p={p} compact={mobile} />
              {mobile && (
                <span className="handcount" title={t.cardsInHand}>
                  <Sprite name="dorso" scale={2} />
                  {p.hand.length}
                </span>
              )}
            </div>
            <div className="seat__row">
              <WeaponChip weapon={p.weapon} />
              {!mobile && (
                <span className="handcount" title={t.cardsInHand}>
                  <Sprite name="dorso" scale={2} />
                  {p.hand.length}
                </span>
              )}
            </div>
            {(p.curses.length > 0 || p.blessings.length > 0) && (
              <div className="seat__statuses">
                <StatusIcons cards={p.curses} kind="curse" />
                <StatusIcons cards={p.blessings} kind="blessing" />
              </div>
            )}
            {reveal && p.hand.length > 0 && (
              <div className="seat__reveal">{p.hand.map((c) => cardName(c.defId, lang)).join(' · ')}</div>
            )}
          </>
        ) : (
          <div className="seat__out">{t.outOfCombat}</div>
        )}
      </div>
      {active && <span className="seat__flag">{t.turnFlag}</span>}
      {deciding && <span className="seat__flag seat__flag--deciding">{t.decideFlag}</span>}
      {!p.eliminated && !mobile && <SeatDetails s={s} p={p} viewer={viewer} side={tipSide} />}
    </div>
  );
}

// ------------------------------------------------------------------ tablero propio

export function MyBoard({
  s,
  p,
  targetable,
  onClick,
  fxClass,
  anchorRef,
  mobile = false,
}: {
  s: GameState;
  p: Player & { dying?: boolean };
  targetable: boolean;
  onClick: () => void;
  fxClass: string;
  anchorRef: Ref<HTMLDivElement>;
  mobile?: boolean;
}) {
  const { t } = useT();
  const active = s.turn.player === p.id && !s.result;
  return (
    <div className={`myboard${mobile ? ' myboard--mobile' : ''}`}>
      {!mobile && (
        <div className="myboard__side myboard__side--curses">
          <EffectList cards={p.curses} kind="curse" label={t.curses} />
        </div>
      )}
      <div
        className={`myboard__main${active ? ' is-active' : ''}${targetable ? ' is-targetable' : ''}${p.dying ? ' is-dying' : ''} ${fxClass}`}
        style={{ '--seat': SEAT_COLORS[p.id] } as CSSProperties}
        onClick={onClick}
      >
        <div className="myboard__figure" ref={anchorRef}>
          {p.eliminated ? (
            <Sprite name="lapida" scale={mobile ? 3 : 4} />
          ) : (
            <Sprite name={characterOf(p.id)} scale={mobile ? 3 : 4} className="idle" />
          )}
          {p.prostrated && !p.eliminated && <Dizzy />}
        </div>
        <div className="myboard__info">
          <div className="myboard__name">
            {p.name}
            {p.prostrated && <span className="tag tag--warn">{t.prostrated}</span>}
            {p.eliminated && <span className="tag">{t.eliminated}</span>}
          </div>
          <div className="myboard__vitals">
            <Hearts hp={p.hp} base={s.options.startingHp} scale={mobile ? 2 : 3} compact={mobile} />
            <ArmorPips p={p} scale={mobile ? 2 : 3} compact={mobile} />
          </div>
          {mobile && (p.curses.length > 0 || p.blessings.length > 0) && (
            <div className="myboard__mobile-statuses">
              <StatusIcons cards={p.curses} kind="curse" />
              <StatusIcons cards={p.blessings} kind="blessing" />
            </div>
          )}
        </div>
        <WeaponChip weapon={p.weapon} big={!mobile} />
      </div>
      {!mobile && (
        <div className="myboard__side myboard__side--blessings">
          <EffectList cards={p.blessings} kind="blessing" label={t.blessings} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ centro: cofre, dado, mazo

export function Center({
  s,
  players,
  roll,
  rolling,
  chestRef,
  dieRef,
  onOpenDiscard,
  mobile = false,
}: {
  s: GameState;
  players: Player[];
  roll: { player: PlayerId; weapon: WeaponId } | null;
  rolling: boolean;
  chestRef: Ref<HTMLDivElement>;
  dieRef: Ref<HTMLDivElement>;
  onOpenDiscard: () => void;
  mobile?: boolean;
}) {
  const { lang, t } = useT();
  return (
    <div className={`center${mobile ? ' center--mobile' : ''}`}>
      <div className="chest" ref={chestRef}>
        <div className="chest__title">{t.weaponChest}</div>
        <div className="chest__grid">
          {WEAPON_DIE.map((w) => {
            const d = weaponDef(w);
            const owner = players.find((p) => p.weapon === w && !p.eliminated);
            return (
              <div
                key={w}
                className={`chest__slot${owner ? ' is-taken' : ''}`}
                title={`${weaponName(w, lang)} ${d.near}/${d.far}: ${weaponText(w, lang)}`}
              >
                <Sprite name={w} scale={mobile ? 2 : 3} />
                <span className="chest__dmg">
                  {d.near}/{d.far}
                </span>
                {owner && (
                  <span className="chest__owner" style={{ background: SEAT_COLORS[owner.id] }}>
                    {owner.name}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="chest__legend">{t.nearFar}</div>
      </div>
      <div className="center__col">
        <div className={`die${rolling ? ' is-hidden' : ''}`} ref={dieRef} title={t.weaponDie}>
          {roll ? <Sprite name={roll.weapon} scale={mobile ? 2 : 3} /> : <span className="die__q">?</span>}
        </div>
        <div className="die__caption">{roll ? `${s.players[roll.player].name}` : t.weaponDie}</div>
        <div className="piles">
          <div className="pile" title={t.deckPile}>
            <span className="pile__stack" />
            <span>{s.deck.length}</span>
          </div>
          <button
            type="button"
            className="pile pile--discard"
            title={t.discardPile}
            aria-label={t.openDiscard(s.discard.length)}
            aria-haspopup="dialog"
            onClick={onOpenDiscard}
          >
            <span className="pile__stack" />
            <span>{s.discard.length}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ registro

/** El registro del motor trae emojis; en la crónica se muestran solo las palabras. */
const cleanLog = (text: string) =>
  text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

export function LogPanel({
  s,
  children,
  mobileOpen = false,
  onClose,
}: {
  s: GameState;
  children?: ReactNode;
  mobileOpen?: boolean;
  onClose?: () => void;
}) {
  const { lang, t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const last = s.log[s.log.length - 1]?.id;
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [last, mobileOpen]);
  return (
    <aside className={`side${mobileOpen ? ' is-open' : ''}`}>
      {children}
      <div className="scroll">
        <div className="scroll__title">
          <span>{t.chronicle}</span>
          {onClose && (
            <button type="button" className="btn btn--small scroll__close" onClick={onClose}>
              ✕
            </button>
          )}
        </div>
        <div className="log" ref={ref}>
          {s.log.map((e) => (
            <div key={e.id} className={`log__entry log__entry--${e.kind}`}>
              {translateLog(cleanLog(e.text), lang)}
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
