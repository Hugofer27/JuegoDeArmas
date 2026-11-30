// Bot genérico. No conoce las cartas una por una: para cada jugada posible
// simula el resultado (suponiendo que nadie se defiende) y elige el mejor según
// `evaluate`. Por eso una carta nueva funciona con los bots sin tocar este archivo.
// Para bots más listos o con personalidad, cambiar los pesos de abajo.

import type { Action, CardType, GameState, Player, PlayerId, WeaponId } from '../engine/types';
import { applyAction, attackTargets, legalActions } from '../engine/engine';
import { getCardDef } from '../engine/cards';
import { proximity } from '../engine/core';
import { WEAPON_DIE, weaponDef } from '../engine/weapons';

/** Cuánto vale tener una carta de cada tipo en la mano. */
const HAND_VALUE: Record<CardType, number> = {
  defensa: 0.9,
  astucia: 0.65,
  armadura: 0.5,
  bendicion: 0.5,
  misterio: 0.45,
  maldicion: 0.4,
  evento: 0.35,
};

export function weaponPower(w: WeaponId | null): number {
  const d = weaponDef(w);
  let v = d.near * 0.6 + d.far * 0.4;
  if (d.ignoresArmor) v += 0.4;
  if (d.drawOnDamage) v += 0.9 * d.drawOnDamage;
  if (d.shieldProof) v += 0.4;
  if (d.prostrateOnAttack) v -= 1.4;
  if (d.lostOnShield) v -= 0.3;
  return v;
}

/** Qué tan buena es el arma `w` ahora mismo para `pid` según la mesa actual. */
function weaponValueNow(s: GameState, pid: PlayerId, w: WeaponId | null): number {
  const me = s.players[pid];
  const wd = weaponDef(w);
  const targets = attackTargets(s, pid);
  if (targets.length === 0) return weaponPower(w);
  let best = 0;
  let farTarget = false;
  let armoredTarget = false;
  for (const t of targets) {
    const prox = proximity(s, pid, t);
    if (prox === 'lejano') farTarget = true;
    if (s.players[t].armor) armoredTarget = true;
    const dmg = prox === 'cercano' ? wd.near : wd.far;
    if (dmg > best) best = dmg;
  }
  let v = best;
  if (best > 0) {
    if (wd.drawOnDamage) v += 1.2 * wd.drawOnDamage;
    if (wd.shieldProof) v += 0.5;
    if (wd.ignoresArmor) v += armoredTarget ? 0.6 : 0.2;
  }
  if (me.sniper && farTarget) v += wd.far * 0.7;
  if (wd.prostrateOnAttack) v -= 1.2;
  if (wd.lostOnShield) v -= 0.35;
  return v;
}

function playerValue(p: Player): number {
  let v = p.hp + (p.armor?.pa ?? 0) * 0.8 + weaponPower(p.weapon) * 0.6;
  v += p.blessings.length * 1.5 - p.curses.length * 1.5;
  v += p.bonusDamage * 0.75 + (p.sniper ? 1.2 : 0);
  if (p.prostrated) v -= 2.5;
  for (const c of p.hand) v += HAND_VALUE[getCardDef(c.defId).type];
  return v;
}

/** Qué tan buena es la situación para `pid` (más alto = mejor). */
export function evaluate(s: GameState, pid: PlayerId): number {
  if (s.result) return s.result.winner === pid ? 1000 : s.result.winner === null ? -200 : -1000;
  const me = s.players[pid];
  if (me.eliminated) return -1000;
  let score = playerValue(me);
  if (s.turn.player === pid && s.turn.canAttack && s.turn.attacksLeft > 1) score += (s.turn.attacksLeft - 1) * 1.6;
  for (const q of s.players) if (q.id !== pid && !q.eliminated) score -= playerValue(q) + 6;
  return score;
}

function simulate(s: GameState, pid: PlayerId, action: Action): number {
  try {
    // Copia ligera sin registro y con otra semilla: el bot no "ve" el dado de verdad.
    const probe: GameState = { ...s, log: [], fx: [], rng: (s.rng ^ 0x5bd1e995) | 0, options: { ...s.options, logLimit: 0 } };
    let st = applyAction(probe, pid, action);
    for (let i = 0; i < 60 && !st.result; i++) {
      if (st.prompt?.kind === 'defend') st = applyAction(st, st.prompt.player, { type: 'noDefense' });
      else if (st.prompt?.kind === 'chooseWeapon' && st.prompt.player === pid) {
        const best = [...st.prompt.weapons].sort((a, b) => weaponValueNow(st, pid, b) - weaponValueNow(st, pid, a))[0];
        st = applyAction(st, pid, { type: 'chooseWeapon', weapon: best });
      } else if (st.prompt?.kind === 'chooseDiscard' && st.prompt.player === pid) {
        const bestUid = pickBestDiscard(st, st.prompt.cardUids);
        st = applyAction(st, pid, { type: 'chooseDiscard', cardUid: bestUid });
      } else break;
    }
    return evaluate(st, pid);
  } catch {
    return -Infinity;
  }
}

function pickBestDiscard(s: GameState, uids: string[], rand?: () => number): string {
  const byUid = new Map(s.discard.map((c) => [c.uid, c]));
  let best = uids[0];
  let bestScore = -Infinity;
  for (const uid of uids) {
    const c = byUid.get(uid);
    if (!c) continue;
    const score = HAND_VALUE[getCardDef(c.defId).type] + (rand ? rand() * 0.2 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = uid;
    }
  }
  return best;
}

export function chooseBotAction(s: GameState, pid: PlayerId, rand: () => number = Math.random): Action {
  const pr = s.prompt;
  if (!pr || pr.player !== pid) throw new Error('El bot no tiene nada que decidir.');
  const me = s.players[pid];

  if (pr.kind === 'weapon') {
    if (!me.weapon) return { type: 'roll' }; // sin arma, siempre conviene lanzar
    const cur = weaponValueNow(s, pid, me.weapon);
    let sum = 0;
    for (const w of WEAPON_DIE) {
      if (w === me.weapon) {
        sum += cur;
      } else {
        const stolen = s.players.some((q) => !q.eliminated && q.id !== pid && q.weapon === w);
        sum += weaponValueNow(s, pid, w) + (stolen ? 0.9 : 0);
      }
    }
    const expected = sum / WEAPON_DIE.length;
    return expected + rand() * 0.25 > cur + 0.15 ? { type: 'roll' } : { type: 'skipRoll' };
  }

  if (pr.kind === 'chooseDiscard') {
    return { type: 'chooseDiscard', cardUid: pickBestDiscard(s, pr.cardUids, rand) };
  }

  if (pr.kind === 'discard') {
    const ranked = [...me.hand].sort(
      (a, b) => HAND_VALUE[getCardDef(a.defId).type] - HAND_VALUE[getCardDef(b.defId).type] || rand() - 0.5,
    );
    return { type: 'discard', cardUids: ranked.slice(0, pr.count).map((c) => c.uid) };
  }

  const options = legalActions(s, pid);
  let best = options[0];
  let bestScore = -Infinity;
  for (const a of options) {
    const score = simulate(s, pid, a) + rand() * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}
