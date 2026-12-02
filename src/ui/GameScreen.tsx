import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  attackTargets,
  cardTargets,
  checkPlay,
  currentActor,
  defenseTargets,
  getCardDef,
  legalDefenses,
  legalPlays,
  weaponDef,
  type Fx,
  type GameState,
  type PlayerId,
  type WeaponId,
} from '../engine';
import { audio } from './audio/audio';
import {
  CardView,
  Center,
  characterOf,
  LogPanel,
  MyBoard,
  Seat,
  SEAT_COLORS,
  SeatDetails,
  type CardLook,
  type TipSide,
} from './components';
import { DevPanel } from './DevPanel';
import { DiscardDialog } from './DiscardDialog';
import { shownPlayers, useDirector } from './fx/director';
import { FxLayer, makeBurst, useEffects, type Pt } from './fx/FxLayer';
import {
  attackLabel,
  cardName,
  LangToggle,
  proxLabel,
  songName,
  translateError,
  translateReason,
  useT,
  weaponName,
} from './i18n';
import { Sprite } from './pixel/Sprite';
import { PALETTE } from './pixel/sprites';
import { Scene } from './Scene';
import { updateSettings, useSettings } from './settings';
import { useMatch, type NetMode } from './useMatch';
import { roomLink, useRoom } from '../net/room';
import type { MatchConfig } from './Setup';

type Mode = { kind: 'idle' } | { kind: 'card'; uid: string; picks: PlayerId[] } | { kind: 'rebound'; uid: string };

const C = PALETTE;

export function GameScreen({
  config,
  onExit,
  onRematch,
  net = { kind: 'local' },
}: {
  config: MatchConfig;
  onExit: () => void;
  onRematch: () => void;
  net?: NetMode;
}) {
  const guestLink = net.kind === 'guest' ? net.link : null;
  useRoom(guestLink);
  const settings = useSettings();
  const { lang, t } = useT();
  const [paused, setPaused] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [inspected, setInspected] = useState<PlayerId | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [winW, setWinW] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const isMobile = winW <= 820;

  const { state: s, dispatch, setState, undo, canUndo, error, setError } = useMatch(
    config,
    { botDelay: settings.speed === 'cine' ? 420 : 110, paused },
    net,
  );
  const online = net.kind !== 'local';
  // Online: tocar el código de sala copia el link, para invitar a alguien a mitad de partida.
  const roomCode = net.kind === 'host' ? net.room.code : net.kind === 'guest' ? net.link.code : null;
  const [linkCopied, setLinkCopied] = useState(false);
  const copyRoomLink = async () => {
    if (!roomCode) return;
    audio.play('click');
    const link = roomLink(roomCode);
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      window.prompt(t.copyLinkPrompt, link);
    }
  };

  const humans = useMemo(() => s.players.filter((p) => !p.isBot).map((p) => p.id), [s.players]);
  const actor = currentActor(s);
  const [revealed, setRevealed] = useState<PlayerId | null>(humans.length === 1 ? humans[0] : null);
  // Online cada uno ve su asiento (anfitrión = hostSeat). Local: el humano que tiene la pantalla.
  const viewer: PlayerId = guestLink
    ? guestLink.seat
    : net.kind === 'host'
      ? net.room.hostSeat
      : humans.length === 0
        ? 0
        : (revealed ?? humans[0]);

  // ---------------------------------------------------------------- anclas en pantalla
  const anchors = useRef(new Map<string, HTMLElement>());
  const anchorRef = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) anchors.current.set(key, el);
      else anchors.current.delete(key);
    },
    [],
  );
  const pt = useCallback((key: string, dy = 0): Pt => {
    const el = anchors.current.get(key);
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 + dy };
  }, []);
  const arenaRef = useRef<HTMLElement>(null);

  // ---------------------------------------------------------------- efectos de cada evento
  const fxItems = useEffects();
  const [lunge, setLunge] = useState<{ pid: PlayerId; dx: number; dy: number } | null>(null);
  const [shownRoll, setShownRoll] = useState<{ player: PlayerId; weapon: WeaponId } | null>(null);

  const onFx = useCallback(
    (fx: Fx, d: number) => {
      const add = fxItems.add;
      const who = s.players[fx.player];
      const at = pt(`p${fx.player}`);
      const above = { x: at.x, y: at.y - 46 };
      switch (fx.kind) {
        case 'turn': {
          const you = fx.player === viewer && !who.isBot;
          add({ kind: 'banner', text: you ? t.yourTurnFx : t.turnOfFx(who.name), sprite: characterOf(fx.player), you, dur: d });
          audio.play(you ? 'turnYou' : 'turnOther');
          break;
        }
        case 'skip':
          add({ kind: 'pop', at: above, sprite: 'estrella', scale: 4, anim: 'spin', dur: d });
          add({ kind: 'text', at: above, text: t.loseTurnFx, tone: 'info', dur: d });
          audio.play('dizzy');
          break;
        case 'card':
          add({ kind: 'cardfly', defId: fx.defId!, from: at, to: pt('table', -20), dur: d });
          audio.play('card');
          break;
        case 'attack': {
          const to = pt(`p${fx.target}`);
          const len = Math.hypot(to.x - at.x, to.y - at.y) || 1;
          setLunge({ pid: fx.player, dx: ((to.x - at.x) / len) * 22, dy: ((to.y - at.y) / len) * 22 });
          const arrow = fx.weapon === 'arco';
          add({
            kind: 'projectile',
            sprite: arrow ? 'flecha' : (fx.weapon ?? 'punos'),
            from: at,
            to,
            dur: d,
            arc: fx.proximity === 'lejano' ? 150 : 60,
            spin: !arrow,
          });
          audio.play(arrow ? 'arrow' : 'swing');
          break;
        }
        case 'damage': {
          const big = (fx.amount ?? 0) >= 4;
          add({ kind: 'text', at: above, text: `-${fx.amount}`, tone: big ? 'dmg-big' : 'dmg', dur: 1300 });
          add({ kind: 'burst', at, particles: makeBurst([C.r, C.R, C.w, C.o], big ? 16 : 10, big ? 90 : 60), dur: 650 });
          audio.play(big ? 'bigHit' : 'hit');
          break;
        }
        case 'heal':
          add({ kind: 'text', at: above, text: `+${fx.amount}`, tone: 'heal', dur: 1200 });
          add({ kind: 'burst', at, particles: makeBurst([C.l, C.e, C.w], 10, 55), dur: 800 });
          audio.play('heal');
          break;
        case 'armor':
          add({ kind: 'pop', at, sprite: 'escudito', scale: 5, anim: 'pop', dur: d });
          add({ kind: 'text', at: above, text: `-${fx.amount} ${t.apUnit}`, tone: 'armor', dur: 1000 });
          audio.play('armor');
          break;
        case 'armorBreak':
          add({ kind: 'pop', at, sprite: 'escudito_roto', scale: 5, anim: 'shatter', dur: d });
          add({ kind: 'burst', at, particles: makeBurst([C.G, C.g, C.d, C.u], 12, 70), dur: 700 });
          audio.play('armorBreak');
          break;
        case 'armorUp':
          add({ kind: 'pop', at, sprite: fx.defId ?? 'escudito', scale: 4, anim: 'drop', dur: d });
          add({ kind: 'text', at: above, text: `+${fx.after} ${t.apUnit}`, tone: 'armor', dur: 1100 });
          audio.play('armorUp');
          break;
        case 'block': {
          if (fx.target !== undefined) {
            const from = pt(`p${fx.target}`);
            const back = { x: at.x + (from.x - at.x) * 0.3, y: at.y - 70 };
            add({
              kind: 'projectile',
              sprite: s.players[fx.target].weapon ?? 'punos',
              from: at,
              to: back,
              dur: Math.round(d * 0.7),
              arc: 60,
              spin: true,
            });
          }
          add({ kind: 'pop', at, sprite: 'escudo', scale: 5, anim: 'pop', dur: d });
          add({ kind: 'burst', at, particles: makeBurst([C.y, C.w, C.o], 14, 80), dur: 600 });
          add({ kind: 'text', at: above, text: t.blockFx, tone: 'block', dur: 1100 });
          audio.play('block');
          break;
        }
        case 'dodge':
          add({ kind: 'text', at: above, text: t.dodgeFx, tone: 'info', dur: 1000 });
          audio.play('dodge');
          break;
        case 'roll': {
          const tableAt = pt('table', -10);
          const land = Math.round(d * 0.58);
          const wd = weaponDef(fx.weapon!);
          const tone: 'new' | 'steal' | 'same' =
            fx.prev === fx.weapon ? 'same' : fx.from !== undefined ? 'steal' : 'new';
          const badge =
            tone === 'same' ? t.alreadyHadFx : tone === 'steal' ? t.stolenFx : undefined;
          add({
            kind: 'die',
            at: tableAt,
            result: fx.weapon!,
            weaponLabel: weaponName(fx.weapon!, lang),
            weaponDmg: `${wd.near}/${wd.far}`,
            badge,
            tone,
            roller: who.name,
            dur: d,
          });
          audio.play('roll', { duration: land / 1000 });
          window.setTimeout(() => {
            setShownRoll({ player: fx.player, weapon: fx.weapon! });
            const burstColors =
              tone === 'steal' ? [C.r, C.y, C.w, C.o] : tone === 'same' ? [C.G, C.g, C.d] : [C.y, C.w, C.o, C.Y];
            add({ kind: 'burst', at: tableAt, particles: makeBurst(burstColors, 16, 95), dur: 700 });
            const from = fx.from !== undefined ? pt(`p${fx.from}`) : tableAt;
            if (fx.prev !== fx.weapon) {
              add({ kind: 'projectile', sprite: fx.weapon!, from, to: pt(`p${fx.player}`), dur: Math.max(240, d - land), arc: 75, spin: false });
            }
            audio.play(tone === 'same' ? 'lose' : tone === 'steal' ? 'steal' : 'pickup');
          }, land);
          break;
        }
        case 'weapon':
          if (fx.weapon) {
            add({ kind: 'pop', at, sprite: fx.weapon, scale: 4, anim: 'pop', dur: d });
            audio.play('pickup');
          } else if (fx.prev) {
            add({ kind: 'projectile', sprite: fx.prev, from: at, to: pt('chest'), dur: d, arc: 40, spin: true });
            audio.play('lose');
          }
          break;
        case 'status': {
          const def = getCardDef(fx.defId!);
          add({ kind: 'pop', at, sprite: def.id, scale: 5, anim: 'drop', dur: d });
          add({
            kind: 'burst',
            at,
            particles: makeBurst(fx.curse ? [C.E, C.V, C.e] : [C.y, C.w, C.Y], 12, 65),
            dur: 800,
          });
          add({ kind: 'text', at: above, text: cardName(def.id, lang), tone: fx.curse ? 'curse' : 'bless', dur: 1200 });
          audio.play(fx.curse ? 'curse' : 'bless');
          break;
        }
        case 'prostrate':
          add({ kind: 'pop', at: above, sprite: 'estrella', scale: 4, anim: 'spin', dur: d });
          add({ kind: 'text', at: above, text: t.prostratedFx, tone: 'gold', dur: 1000 });
          audio.play('dizzy');
          break;
        case 'death':
          add({ kind: 'pop', at, sprite: 'lapida', scale: 5, anim: 'slam', dur: d });
          add({ kind: 'burst', at, particles: makeBurst([C.G, C.d, C.w, C.m], 18, 100), dur: 900 });
          add({ kind: 'text', at: above, text: t.eliminatedFx, tone: 'dmg-big', dur: 1500 });
          audio.play('death');
          break;
      }
    },
    [fxItems.add, pt, s.players, viewer, lang, t],
  );

  const director = useDirector(s, settings.speed, viewer, onFx);
  const { current, busy } = director;
  useEffect(() => setPaused(busy), [busy]);
  useEffect(() => {
    if (current?.kind !== 'attack') setLunge(null);
  }, [current]);

  const shown = useMemo(() => shownPlayers(s, current, director.queue), [s, current, director.queue]);

  // ---------------------------------------------------------------- música y tensión
  useEffect(() => {
    audio.unlock();
    audio.startMusic();
    return () => audio.stopMusic();
  }, []);
  useEffect(() => {
    const total = shown.length;
    const alive = shown.filter((p) => !p.eliminated);
    const lowest = alive.length ? Math.min(...alive.map((p) => p.hp)) : 0;
    let tension = total <= 2 ? 0.15 : ((total - alive.length) / (total - 2)) * 0.5;
    if (alive.length <= 2) tension = Math.max(tension, total <= 2 ? 0.2 : 0.55);
    tension += lowest <= 2 ? 0.45 : lowest <= 4 ? 0.25 : lowest <= 6 ? 0.1 : 0;
    audio.setTension(tension);
  }, [shown]);

  const ended = !!s.result && !busy;
  useEffect(() => {
    if (!ended || !s.result) return;
    audio.stopMusic();
    const youWon = s.result.winner !== null && !s.players[s.result.winner].isBot;
    audio.play(youWon || humans.length === 0 ? 'victory' : 'defeat');
  }, [ended, s.result, s.players, humans.length]);

  // Espacio = saltar animaciones
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'INPUT') {
        e.preventDefault();
        director.skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [director]);

  // ---------------------------------------------------------------- selección y entrada
  const needsCurtain = !online && humans.length > 1 && actor !== null && !s.players[actor].isBot && revealed !== actor && !busy;
  const me = s.players[viewer];
  const meShown = shown[viewer];
  const prompt = !busy && actor === viewer && !needsCurtain && !me.isBot ? s.prompt : null;

  const [sel, setSel] = useState<{ for: GameState; mode: Mode; discard: string[] }>({ for: s, mode: { kind: 'idle' }, discard: [] });
  const mode: Mode = sel.for === s ? sel.mode : { kind: 'idle' };
  const discardSel = sel.for === s ? sel.discard : [];
  const setMode = (m: Mode) => setSel({ for: s, mode: m, discard: discardSel });
  const setDiscardSel = (fn: (prev: string[]) => string[]) => setSel({ for: s, mode, discard: fn(discardSel) });
  const [reveal, setReveal] = useState(false);

  useEffect(() => {
    if (!error) return;
    audio.play('error');
    const timer = setTimeout(() => setError(null), 3200);
    return () => clearTimeout(timer);
  }, [error, setError]);

  const act = (a: Parameters<typeof dispatch>[1]) => {
    audio.play('click');
    setInspected(null);
    dispatch(viewer, a);
  };

  const playable = useMemo(
    () => new Set(prompt?.kind === 'play' ? legalPlays(s, viewer).map((a) => a.cardUid) : []),
    [s, prompt, viewer],
  );
  const defenses = useMemo(
    () => new Set(prompt?.kind === 'defend' ? legalDefenses(s, viewer, prompt.attack).map((c) => c.uid) : []),
    [s, prompt, viewer],
  );

  const selectedCard = mode.kind === 'card' ? me.hand.find((c) => c.uid === mode.uid) : undefined;
  const selectedDef = selectedCard ? getCardDef(selectedCard.defId) : null;
  const needsConfirm = !!selectedDef && (selectedDef.target === 'none' || selectedDef.target === 'self');

  const confirmPlay = () => {
    if (mode.kind !== 'card' || !selectedDef) return;
    act({ type: 'play', cardUid: mode.uid, targets: [] });
  };

  const lookFor = (uid: string): CardLook => {
    if (!prompt) return undefined;
    if (prompt.kind === 'play') {
      if (mode.kind === 'card' && mode.uid === uid) return 'selected';
      return playable.has(uid) ? 'playable' : 'disabled';
    }
    if (prompt.kind === 'defend') {
      if (mode.kind === 'rebound' && mode.uid === uid) return 'selected';
      return defenses.has(uid) ? 'defend' : 'disabled';
    }
    if (prompt.kind === 'discard') return discardSel.includes(uid) ? 'discard' : undefined;
    return 'disabled';
  };

  const onCardClick = (uid: string) => {
    if (!prompt) return;
    const card = me.hand.find((c) => c.uid === uid)!;
    const def = getCardDef(card.defId);
    if (prompt.kind === 'play') {
      if (mode.kind === 'card' && mode.uid === uid) {
        if (needsConfirm) confirmPlay();
        else setMode({ kind: 'idle' });
        return;
      }
      if (!playable.has(uid)) {
        if (def.type === 'defensa') setError('Las defensas se juegan cuando te atacan.');
        else setError(checkPlay(s, viewer, card, []) ?? `${def.name} no tiene objetivos válidos ahora.`);
        return;
      }
      audio.play('select');
      setMode({ kind: 'card', uid, picks: [] });
    } else if (prompt.kind === 'defend') {
      if (!defenses.has(uid)) return setError('Esa carta no sirve contra este ataque.');
      if (def.defense?.needsTarget) {
        audio.play('select');
        setMode({ kind: 'rebound', uid });
      } else act({ type: 'defend', cardUid: uid });
    } else if (prompt.kind === 'discard') {
      audio.play('select');
      setDiscardSel((cur) => (cur.includes(uid) ? cur.filter((u) => u !== uid) : cur.length < prompt.count ? [...cur, uid] : cur));
    }
  };

  const targetSet = useMemo(() => {
    if (prompt?.kind === 'attack') return new Set(attackTargets(s, viewer));
    if (mode.kind === 'rebound') return new Set(defenseTargets(s, viewer));
    if (mode.kind === 'card' && selectedDef && !needsConfirm)
      return new Set(cardTargets(s, viewer, selectedDef).filter((target) => !mode.picks.includes(target)));
    return new Set<PlayerId>();
  }, [prompt, mode, s, viewer, selectedDef, needsConfirm]);

  const onTarget = (target: PlayerId) => {
    if (targetSet.has(target)) {
      if (prompt?.kind === 'attack') return act({ type: 'attack', target });
      if (mode.kind === 'rebound') return act({ type: 'defend', cardUid: mode.uid, target });
      if (mode.kind !== 'card' || !selectedDef) return;
      act({ type: 'play', cardUid: mode.uid, targets: [target] });
      return;
    }
    if (isMobile && target !== viewer && !shown[target]?.eliminated) {
      audio.play('click');
      setInspected((cur) => (cur === target ? null : target));
    }
  };

  // ---------------------------------------------------------------- textos de ayuda
  let banner = '';
  let bannerKind = '';
  if (s.result) banner = busy ? '' : translateReason(s.result.reason, lang);
  else if (busy) banner = '';
  else if (!prompt) {
    const who = actor !== null ? s.players[actor] : null;
    if (meShown.eliminated && !me.isBot) banner = t.spectating;
    else if (who && s.prompt?.kind === 'defend') banner = t.decidingDefense(who.name);
    else banner = t.turnOfBanner(s.players[s.turn.player].name);
  } else if (prompt.kind === 'weapon') banner = t.weaponPhaseBanner;
  else if (prompt.kind === 'play') {
    if (mode.kind === 'card' && selectedDef) {
      bannerKind = 'target';
      const cname = cardName(selectedDef.id, lang);
      if (needsConfirm) banner = t.confirmPlayBanner(cname);
      else banner = t.pickTargetBanner(cname);
    } else banner = s.turn.canAttack ? t.playPhaseCanAttack : t.playPhaseNoAttack;
  } else if (prompt.kind === 'chooseWeapon') {
    bannerKind = 'target';
    banner = prompt.temporary ? t.chooseWeaponTempBanner : t.chooseWeaponPermBanner;
  } else if (prompt.kind === 'chooseDiscard') {
    bannerKind = 'target';
    banner = t.chooseDiscardBanner;
  } else if (prompt.kind === 'attack') {
    bannerKind = 'target';
    const buffs = [me.bonusDamage > 0 ? t.bonusDmgShort(me.bonusDamage) : '', me.sniper ? t.sniperShort : ''].filter(Boolean);
    const buffNote = buffs.length ? ` (${buffs.join(', ')})` : '';
    banner = prompt.remaining > 1 ? t.attackPhaseMulti(prompt.remaining, buffNote) : t.attackPhaseSingle(buffNote);
  } else if (prompt.kind === 'discard') banner = t.discardBanner(prompt.count);
  else if (prompt.kind === 'defend' && mode.kind === 'rebound') {
    bannerKind = 'target';
    banner = t.reboundBanner;
  }

  const defendInfo = (() => {
    if (prompt?.kind !== 'defend' || mode.kind === 'rebound') return null;
    const atk = prompt.attack;
    const expected = atk.ignoresArmor || !me.armor ? atk.damage : Math.max(0, atk.damage - me.armor.pa);
    const notes: string[] = [];
    if (atk.shieldProof) notes.push(t.flailNote);
    if (atk.unblockable) notes.push(t.shieldbreakerNote);
    if (atk.ignoresArmor) notes.push(t.ignoresArmorNote);
    return { atk, expected, notes };
  })();

  // ---------------------------------------------------------------- clases de efecto por asiento
  const fxClassFor = (pid: PlayerId): string => {
    if (!current) return '';
    if (current.player !== pid) return '';
    switch (current.kind) {
      case 'attack':
        return 'fx-lunge';
      case 'damage':
        return (current.amount ?? 0) >= 4 ? 'fx-hit fx-hit--big' : 'fx-hit';
      case 'block':
        return 'fx-block';
      case 'dodge':
        return 'fx-dodge';
      case 'heal':
        return 'fx-heal';
      case 'status':
        return current.curse ? 'fx-curse' : 'fx-bless';
      case 'turn':
        return 'fx-turn';
      default:
        return '';
    }
  };
  const lungeStyle = (pid: PlayerId) =>
    lunge && lunge.pid === pid ? ({ '--lx': `${lunge.dx}px`, '--ly': `${lunge.dy}px` } as CSSProperties) : {};
  const shake =
    current && ((current.kind === 'damage' && (current.amount ?? 0) >= 3) || current.kind === 'death')
      ? (current.amount ?? 0) >= 5 || current.kind === 'death'
        ? ' shake shake--big'
        : ' shake'
      : '';

  const n = s.players.length;
  const tipSide = (pid: PlayerId): TipSide => {
    const k = (pid - viewer + n) % n;
    const ang = ((90 + (k * 360) / n) * Math.PI) / 180;
    if (Math.sin(ang) < -0.6) return 'below';
    return Math.cos(ang) < 0 ? 'right' : 'left';
  };
  const seatStyle = (pid: PlayerId): CSSProperties => {
    const k = (pid - viewer + n) % n;
    const ang = ((90 + (k * 360) / n) * Math.PI) / 180;
    return { left: `${50 + 37 * Math.cos(ang)}%`, top: `${55 + 41 * Math.sin(ang)}%`, ...lungeStyle(pid) };
  };

  // Orden horario de rivales a partir del jugador actual (izquierda -> arriba -> derecha)
  const orderedOpponents = useMemo(() => {
    const list = [];
    for (let k = 1; k < n; k++) {
      const pid = (viewer + k) % n;
      list.push(shown[pid]);
    }
    return list;
  }, [shown, viewer, n]);

  const fan = me.hand.length;
  const span = Math.max(260, winW - (winW <= 1350 ? 250 : 310) - 2 * 200 - 156);
  const spread = Math.min(122, span / Math.max(fan - 1, 1));
  const danger = !meShown.eliminated && meShown.hp > 0 && meShown.hp <= 3 && !me.isBot;
  const winner = s.result?.winner ?? null;
  const inspectedPlayer = inspected !== null && !shown[inspected]?.eliminated ? shown[inspected] : null;
  const defending = s.prompt?.kind === 'defend';
  const steps = [
    { id: 'start', label: t.turnStart },
    { id: 'weapon', label: t.turnDie },
    { id: 'draw', label: t.turnDraw },
    { id: 'play', label: t.turnCard },
    { id: 'attack', label: t.turnAttack },
    { id: 'discard', label: t.turnEnd },
  ];
  let activeStep = s.turn.phase;
  if (defending) activeStep = 'attack';
  else if (s.prompt?.kind === 'chooseWeapon' || s.prompt?.kind === 'chooseDiscard') activeStep = 'play';
  else if (current?.player === s.turn.player) {
    if (current.kind === 'turn') activeStep = 'start';
    if (current.kind === 'roll' && s.turn.phase === 'play') activeStep = 'weapon';
    if (current.kind === 'attack' && s.turn.phase === 'discard') activeStep = 'attack';
  }
  const stepIndex = steps.findIndex((step) => step.id === activeStep);
  const openDiscard = () => {
    audio.play('click');
    setDiscardOpen(true);
  };

  return (
    <div className={`game${shake}${isMobile ? ' game--mobile' : ''}`}>
      <Scene arenaRef={arenaRef} />
      {danger && <div className="danger" />}

      <div className="turn-track">
        <ol className="turn-steps" role="list" aria-label={t.turnSteps}>
          {steps.map((step, index) => {
            const defenseStep = defending && step.id === 'attack';
            return (
              <li key={step.id} aria-current={!ended && index === stepIndex ? 'step' : undefined}
                className={defenseStep ? 'is-defense' : index < stepIndex ? 'is-past' : undefined}
                aria-label={defenseStep ? `${step.label} · ${t.turnDefense}` : undefined}>
                {defenseStep ? t.turnDefense : step.label}
              </li>
            );
          })}
        </ol>
        <button type="button" className="turn-track__discard" aria-haspopup="dialog"
          aria-label={t.openDiscard(s.discard.length)} onClick={openDiscard}>
          {t.discardPile} <strong>{s.discard.length}</strong>
        </button>
      </div>

      <main className="arena" ref={arenaRef}>
        {!isMobile && (
          <>
            <div className="torch torch--l">
              <Sprite name="llama_a" scale={3} className="torch__flame torch__flame--a" />
              <Sprite name="llama_b" scale={3} className="torch__flame torch__flame--b" />
              <Sprite name="antorcha" scale={3} />
            </div>
            <div className="torch torch--r">
              <Sprite name="llama_b" scale={3} className="torch__flame torch__flame--a" />
              <Sprite name="llama_a" scale={3} className="torch__flame torch__flame--b" />
              <Sprite name="antorcha" scale={3} />
            </div>
          </>
        )}
        <div className="table-anchor" ref={anchorRef('table')} />

        <div className="topbar">
          <button
            className="btn btn--small"
            onClick={() => {
              audio.play('click');
              onExit();
            }}
          >
            {t.menu}
          </button>
          <span className="topbar__turn">{t.turnN(s.turn.number)}</span>
          {roomCode && (
            <button className="topbar__room" title={t.copyRoomLink} onClick={copyRoomLink}>
              {linkCopied ? t.copied : t.roomCode(roomCode)}
            </button>
          )}
        </div>

        <div className="hud">
          {isMobile && (
            <button
              className={`hud__btn hud__btn--text${logOpen ? ' is-active' : ''}`}
              onClick={() => {
                audio.play('click');
                setLogOpen((v) => !v);
              }}
              title={t.chronicle}
            >
              {t.chronicle}
            </button>
          )}
          <LangToggle compact />
          <div className="seg seg--hud" role="group" aria-label={t.paceGroupAria}>
            <button
              className={settings.speed === 'cine' ? 'is-on' : ''}
              onClick={() => {
                audio.play('click');
                updateSettings({ speed: 'cine' });
              }}
              title={t.cineTitle}
            >
              <Sprite name="cine" scale={2} /> {!isMobile && t.cineShort}
            </button>
            <button
              className={settings.speed === 'rapido' ? 'is-on' : ''}
              onClick={() => {
                audio.play('click');
                updateSettings({ speed: 'rapido' });
              }}
              title={t.fastTitle}
            >
              <Sprite name="rayo" scale={2} /> {!isMobile && t.fast}
            </button>
          </div>
          <button
            className={`hud__btn${settings.music ? '' : ' is-off'}`}
            onClick={() => {
              audio.unlock();
              updateSettings({ music: !settings.music });
            }}
            title={settings.music ? t.musicOnTitle(songName(audio.songName, lang)) : t.musicOffTitle}
            aria-pressed={settings.music}
          >
            <Sprite name="nota" scale={2} />
          </button>
          <button
            className={`hud__btn${settings.sfx ? '' : ' is-off'}`}
            onClick={() => {
              audio.unlock();
              updateSettings({ sfx: !settings.sfx });
              audio.play('click');
            }}
            title={settings.sfx ? t.sfxOnTitle : t.sfxOffTitle}
            aria-pressed={settings.sfx}
          >
            <Sprite name="parlante" scale={2} />
          </button>
        </div>
        {busy && (
          <button type="button" className="skiphint" onClick={() => director.skip()}>
            {t.skipHint}
          </button>
        )}

        {isMobile ? (
          <div className="mobile-arena-stack">
            <div className={`mobile-opponents mobile-opponents--n${Math.min(5, orderedOpponents.length)}`}>
              {orderedOpponents.map((p) => (
                <Seat
                  key={p.id}
                  s={s}
                  p={p}
                  viewer={viewer}
                  style={lungeStyle(p.id)}
                  targetable={targetSet.has(p.id)}
                  picked={mode.kind === 'card' && mode.picks.includes(p.id)}
                  onClick={() => onTarget(p.id)}
                  reveal={reveal}
                  fxClass={fxClassFor(p.id)}
                  anchorRef={anchorRef(`p${p.id}`)}
                  tipSide="below"
                  mobile
                />
              ))}
            </div>
            <Center
              s={s}
              players={shown}
              roll={shownRoll}
              rolling={current?.kind === 'roll'}
              chestRef={anchorRef('chest')}
              dieRef={anchorRef('die')}
              onOpenDiscard={openDiscard}
              mobile
            />
          </div>
        ) : (
          <>
            <Center
              s={s}
              players={shown}
              roll={shownRoll}
              rolling={current?.kind === 'roll'}
              chestRef={anchorRef('chest')}
              dieRef={anchorRef('die')}
              onOpenDiscard={openDiscard}
            />
            {shown
              .filter((p) => p.id !== viewer)
              .map((p) => (
                <Seat
                  key={p.id}
                  s={s}
                  p={p}
                  viewer={viewer}
                  style={seatStyle(p.id)}
                  targetable={targetSet.has(p.id)}
                  picked={mode.kind === 'card' && mode.picks.includes(p.id)}
                  onClick={() => onTarget(p.id)}
                  reveal={reveal}
                  fxClass={fxClassFor(p.id)}
                  anchorRef={anchorRef(`p${p.id}`)}
                  tipSide={tipSide(p.id)}
                />
              ))}
          </>
        )}

        {config.dev && net.kind !== 'guest' && (
          <DevPanel
            s={s}
            viewer={viewer}
            setState={(ns) => {
              director.skip();
              setState(ns);
            }}
            undo={() => {
              director.skip();
              undo();
            }}
            canUndo={canUndo}
            reveal={reveal}
            setReveal={setReveal}
          />
        )}
        {banner && <div className={`banner${bannerKind ? ` banner--${bannerKind}` : ''}`}>{banner}</div>}
        {prompt?.kind === 'chooseWeapon' && (
          <div className="choose-weapon">
            <div className="choose-weapon__title">
              {prompt.temporary ? t.chooseWeaponTempTitle : t.chooseWeaponPermTitle}
            </div>
            <div className="choose-weapon__list">
              {prompt.weapons.map((wId) => {
                const wd = weaponDef(wId);
                return (
                  <button
                    key={wId}
                    className="btn choose-weapon__btn"
                    onClick={() => act({ type: 'chooseWeapon', weapon: wId })}
                  >
                    <Sprite name={wId} scale={3} />
                    <span>{weaponName(wId, lang)}</span>
                    <small>
                      {wd.near}/{wd.far}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {prompt?.kind === 'chooseDiscard' &&
          (() => {
            const allowed = new Set(prompt.cardUids);
            const grouped: { uid: string; defId: string; count: number }[] = [];
            const byDef = new Map<string, { uid: string; defId: string; count: number }>();
            for (const c of s.discard) {
              if (!allowed.has(c.uid)) continue;
              const prev = byDef.get(c.defId);
              if (prev) prev.count += 1;
              else {
                const item = { uid: c.uid, defId: c.defId, count: 1 };
                byDef.set(c.defId, item);
                grouped.push(item);
              }
            }
            return (
              <div className="choose-discard">
                <div className="choose-weapon__title">{t.chooseDiscardTitle}</div>
                <div className="choose-discard__grid">
                  {grouped.map((item) => (
                    <div key={item.uid} className="choose-discard__item">
                      {item.count > 1 && <span className="choose-discard__qty">×{item.count}</span>}
                      <CardView
                        defId={item.defId}
                        look="playable"
                        onClick={() => act({ type: 'chooseDiscard', cardUid: item.uid })}
                      />
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        {defendInfo && (
          <div className="defend">
            <div className="defend__title">
              <Sprite name={characterOf(defendInfo.atk.attacker)} scale={3} />
              <span>{t.attacksYou(s.players[defendInfo.atk.attacker].name)}</span>
            </div>
            <div className="defend__detail">
              {attackLabel(defendInfo.atk.label, lang)} · <Sprite name={defendInfo.atk.weapon ?? 'punos'} scale={2} />{' '}
              {weaponName(defendInfo.atk.weapon, lang)} · {proxLabel(defendInfo.atk.proximity, lang)}
            </div>
            <div className="defend__dmg">
              {t.damageAmt(defendInfo.atk.damage)}
              {defendInfo.expected !== defendInfo.atk.damage && <small>{t.afterArmor(defendInfo.expected)}</small>}
            </div>
            {defendInfo.notes.map((note) => (
              <div key={note} className="defend__note">
                {note}
              </div>
            ))}
            <div className="defend__hint">{defenses.size ? t.defendHintHas : t.defendHintNone}</div>
          </div>
        )}
      </main>

      {isMobile && logOpen && <div className="side-backdrop" onClick={() => setLogOpen(false)} />}
      <LogPanel s={s} mobileOpen={logOpen} onClose={isMobile ? () => setLogOpen(false) : undefined} />

      <section className="bottom">
        <div className="myboard-wrap" style={lungeStyle(viewer)}>
          <MyBoard
            s={s}
            p={meShown}
            targetable={targetSet.has(viewer)}
            onClick={() => onTarget(viewer)}
            fxClass={fxClassFor(viewer)}
            anchorRef={anchorRef(`p${viewer}`)}
            mobile={isMobile}
          />
        </div>

        <div className={`hand${isMobile ? ' hand--mobile' : ''}`}>
          {!needsCurtain &&
            me.hand.map((c, i) => {
              const off = i - (fan - 1) / 2;
              const look = lookFor(c.uid);
              return (
                <div
                  key={c.uid}
                  className={`hand__slot${look === 'selected' ? ' is-selected' : ''}`}
                  style={
                    isMobile
                      ? undefined
                      : ({
                          '--x': `${off * spread}px`,
                          '--y': `${Math.abs(off) ** 1.6 * 5}px`,
                          '--rot': `${off * 3.5}deg`,
                          zIndex: i + 1,
                        } as CSSProperties)
                  }
                >
                  <CardView
                    defId={c.defId}
                    look={look}
                    onClick={() => onCardClick(c.uid)}
                    onHover={() => (look === 'playable' || look === 'defend') && audio.play('hover')}
                  />
                </div>
              );
            })}
          {me.hand.length === 0 && !meShown.eliminated && <div className="hand__empty">{t.noCards}</div>}
        </div>

        <div className="actions">
          {prompt?.kind === 'weapon' && (
            <>
              <button className="btn btn--gold" onClick={() => act({ type: 'roll' })}>
                {t.rollDie}
                <small>{t.free}</small>
              </button>
              <button className="btn" onClick={() => act({ type: 'skipRoll' })}>
                {t.skipRoll}
              </button>
            </>
          )}
          {prompt?.kind === 'play' &&
            (needsConfirm ? (
              <>
                <button className="btn btn--gold" onClick={confirmPlay}>
                  {t.playCardBtn(cardName(selectedDef!.id, lang))}
                </button>
                <button className="btn" onClick={() => setMode({ kind: 'idle' })}>
                  {t.cancel}
                </button>
              </>
            ) : mode.kind === 'card' ? (
              <button className="btn" onClick={() => setMode({ kind: 'idle' })}>
                {t.cancel}
              </button>
            ) : (
              <button className="btn btn--end" onClick={() => act({ type: 'skipPlay' })}>
                {s.turn.canAttack ? t.goToAttack : t.endTurn}
              </button>
            ))}
          {prompt?.kind === 'attack' && (
            <button className="btn btn--end" onClick={() => act({ type: 'endTurn' })}>
              {t.endTurn}
            </button>
          )}
          {prompt?.kind === 'defend' &&
            (mode.kind === 'rebound' ? (
              <button className="btn" onClick={() => setMode({ kind: 'idle' })}>
                {t.cancel}
              </button>
            ) : (
              <button className="btn btn--danger" onClick={() => act({ type: 'noDefense' })}>
                {t.takeHit}
              </button>
            ))}
          {prompt?.kind === 'discard' && (
            <button
              className="btn btn--danger"
              disabled={discardSel.length !== prompt.count}
              onClick={() => act({ type: 'discard', cardUids: discardSel })}
            >
              {t.discardBtn(discardSel.length, prompt.count)}
            </button>
          )}
        </div>
      </section>

      {discardOpen && !needsCurtain && !ended && <DiscardDialog cards={s.discard} onClose={() => setDiscardOpen(false)} />}

      <FxLayer items={fxItems.items} />
      {error && <div className="toast">{translateError(error, lang)}</div>}

      {isMobile && inspectedPlayer && (
        <div className="overlay overlay--light" onClick={() => setInspected(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <SeatDetails
              s={s}
              p={inspectedPlayer}
              viewer={viewer}
              side="below"
              modal
              onClose={() => setInspected(null)}
            />
          </div>
        </div>
      )}

      {needsCurtain && actor !== null && (
        <div className="overlay">
          <div className="overlay__box">
            <Sprite name={characterOf(actor)} scale={6} className="idle" />
            <h2>{t.turnOfFx(s.players[actor].name)}</h2>
            <p>{t.passScreenHint}</p>
            <button
              className="btn btn--gold"
              onClick={() => {
                audio.play('click');
                setDiscardOpen(false);
                setRevealed(actor);
              }}
            >
              {t.seeMyHand}
            </button>
          </div>
        </div>
      )}

      {guestLink && guestLink.status === 'reconnecting' && (
        <div className="overlay">
          <div className="overlay__box">
            <Sprite name={characterOf(viewer)} scale={6} className="idle" />
            <h2>{t.reconnectingTitle}</h2>
            <p>{t.reconnecting}</p>
            <button className="btn" onClick={onExit}>
              {t.menu}
            </button>
          </div>
        </div>
      )}

      {guestLink && (guestLink.status === 'closed' || guestLink.status === 'error') && (
        <div className="overlay">
          <div className="overlay__box">
            <Sprite name="lapida" scale={6} />
            <h2>{t.disconnectedTitle}</h2>
            <p>{guestLink.error ? translateError(guestLink.error, lang) : t.disconnectedDefault}</p>
            <div className="overlay__buttons">
              <button
                className="btn btn--gold"
                onClick={() => {
                  audio.play('click');
                  guestLink.retry();
                }}
              >
                {t.retry}
              </button>
              <button className="btn" onClick={onExit}>
                {t.menu}
              </button>
            </div>
          </div>
        </div>
      )}

      {ended && s.result && (
        <div className="overlay overlay--end">
          <div className="confetti" aria-hidden="true">
            {Array.from({ length: 36 }, (_, i) => (
              <span
                key={i}
                style={
                  {
                    left: `${(i * 97) % 100}%`,
                    '--c': [C.y, C.r, C.u, C.e, C.v, C.o][i % 6],
                    animationDelay: `${(i % 9) * 0.18}s`,
                    animationDuration: `${2.2 + (i % 5) * 0.35}s`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div className="overlay__box overlay__box--end">
            {winner !== null ? (
              <Sprite name={characterOf(winner)} scale={8} className="idle" />
            ) : (
              <Sprite name="lapida" scale={8} />
            )}
            <h2 style={winner !== null ? { color: SEAT_COLORS[winner] } : undefined}>
              {winner !== null ? t.winsTitle(s.players[winner].name) : t.drawTitle}
            </h2>
            <p>
              {translateReason(s.result.reason, lang)} · {t.turnsCount(s.turn.number)}
            </p>
            {guestLink && <p>{t.waitingRematch}</p>}
            <div className="overlay__buttons">
              {!guestLink && (
                <button
                  className="btn btn--gold"
                  onClick={() => {
                    audio.play('click');
                    onRematch();
                  }}
                >
                  {t.rematch}
                </button>
              )}
              <button
                className="btn"
                onClick={() => {
                  audio.play('click');
                  onExit();
                }}
              >
                {t.menu}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
