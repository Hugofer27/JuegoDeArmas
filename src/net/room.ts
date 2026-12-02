// ============================================================================
//  JUEGO ONLINE (P2P)
// ============================================================================
//  El anfitrión crea una sala con un código (p. ej. K7QX2) y comparte un link
//  ...JuegoDeArmas/#sala=K7QX2. Los invitados abren el link y se conectan
//  directo al navegador del anfitrión (WebRTC vía PeerJS).
//
//  El anfitrión corre el motor y los bots. Los invitados solo mandan sus
//  acciones y reciben la partida "redactada" (sin ver manos ajenas ni el mazo).
//  PeerJS usa su servidor público gratuito solo para presentar a los navegadores;
//  la partida viaja directo entre ellos.
// ============================================================================

import Peer, { type DataConnection } from 'peerjs';
import { useSyncExternalStore } from 'react';
import { redactFor, type Action, type GameState, type PlayerId, type SeatSetup } from '../engine';

const PREFIX = 'juego-de-armas-sala-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newRoomCode(): string {
  return Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
}

export function roomLink(code: string): string {
  return `${location.origin}${location.pathname}#sala=${code}`;
}

export function roomFromHash(): string | null {
  const m = /sala=([A-Z0-9]{5})/i.exec(location.hash);
  return m ? m[1].toUpperCase() : null;
}

// ------------------------------------------------------------------ sesión del invitado
//  Se guarda en sessionStorage (por pestaña): si el invitado recarga, vuelve solo a
//  la sala y el anfitrión lo reconoce por su ficha (token) aunque aún no lo haya
//  dado por caído. Cada pestaña tiene su propia ficha, así se puede probar con varias.

const TOKEN_KEY = 'armas.ficha';
const SESSION_KEY = 'armas.sala';
let memoryToken = '';

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // modo privado estricto: sin memoria entre recargas
  }
}

/** Ficha de esta pestaña ante el anfitrión. */
export function guestToken(): string {
  const store = session();
  let token = store?.getItem(TOKEN_KEY) || memoryToken;
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    store?.setItem(TOKEN_KEY, token);
    memoryToken = token;
  }
  return token;
}

/** Recuerda en qué sala está esta pestaña, para volver sola al recargar. */
export function rememberRoom(code: string, name: string): void {
  session()?.setItem(SESSION_KEY, JSON.stringify({ code, name }));
}

export function forgetRoom(): void {
  session()?.removeItem(SESSION_KEY);
}

/** Nombre con el que esta pestaña entró a la sala `code`, o null si no estaba en ella. */
export function rememberedName(code: string): string | null {
  try {
    const saved = JSON.parse(session()?.getItem(SESSION_KEY) || 'null') as { code: string; name: string } | null;
    return saved && saved.code === code && saved.name ? saved.name : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ mensajes

export type ToHost = { t: 'hello'; name: string; token: string } | { t: 'action'; action: Action } | { t: 'ping' };

export interface LobbySeat {
  name: string;
  kind: 'host' | 'guest';
  connected: boolean;
}

export type ToGuest =
  | { t: 'lobby'; seats: LobbySeat[]; started: boolean }
  | { t: 'state'; seat: PlayerId; state: GameState }
  | { t: 'error'; message: string }
  | { t: 'kick'; message: string }
  | { t: 'ping' };

/** Cada cuánto se mandan latidos, y tras cuánto silencio se da por caída la conexión. */
const PING_MS = 2000;
const TIMEOUT_MS = 10000;
/** Invitado: tiempo máximo para entrar la primera vez. */
const CONNECT_MS = 15000;
/** Invitado sin conexión: un intento de reconexión cada RETRY_MS, hasta GIVE_UP_MS. */
const RETRY_MS = 5000;
const GIVE_UP_MS = 120000;
const MAX_PLAYERS = 6;

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PEER_ERRORS: Record<string, string> = {
  'peer-unavailable': 'No encontré esa sala. Revisa el link o pídele al anfitrión que la vuelva a crear.',
  network: 'No hay conexión con el servidor de salas. Revisa tu internet.',
  'server-error': 'El servidor de salas no responde. Intenta de nuevo en un rato.',
  'browser-incompatible': 'Este navegador no soporta juego online. Usa Chrome, Edge o Firefox.',
  'socket-error': 'Se cortó la conexión con el servidor de salas.',
};

function peerErrorText(type: string, fallback: string): string {
  return PEER_ERRORS[type] ?? fallback;
}

/** Base con suscripción para React (useSyncExternalStore). */
class Observable {
  private listeners = new Set<() => void>();
  version = 0;
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  protected changed(): void {
    this.version++;
    this.listeners.forEach((l) => l());
  }
}

export function useRoom<T extends Observable>(room: T | null): number {
  return useSyncExternalStore(
    room ? room.subscribe : () => () => {},
    () => (room ? room.version : 0),
  );
}

// ------------------------------------------------------------------ anfitrión

interface Guest {
  conn: DataConnection;
  name: string;
  token: string; // ficha de su pestaña: con ella recupera su asiento si se corta
  seat: PlayerId | null; // asiento en la partida (null = en la sala de espera o esperando la revancha)
  connected: boolean;
  lastSeen: number;
}

export class HostRoom extends Observable {
  code = newRoomCode();
  status: 'opening' | 'open' | 'error' = 'opening';
  error = '';
  started = false;
  hostSeat: PlayerId = 0;
  private peer: Peer | null = null;
  private guests: Guest[] = [];
  private lastState: GameState | null = null;
  private heartbeat = 0;

  /** El juego conecta aquí cómo aplicar acciones de invitados. Devuelve un error o null. */
  onAction: (seat: PlayerId, action: Action) => string | null = () => 'La partida aún no empieza.';
  /** Avisos de conexión/desconexión durante la partida. */
  onSeatConnection: (seat: PlayerId, connected: boolean) => void = () => {};
  /** Alguien llega a mitad de partida: el juego le da el asiento de un bot (o null si no hay libre). */
  claimSeat: (name: string, reserved: PlayerId[]) => PlayerId | null = () => null;

  constructor(public hostName: string) {
    super();
    this.open();
    this.heartbeat = window.setInterval(() => this.beat(), PING_MS);
  }

  /** Latido: avisa que seguimos y suelta a quien lleva mucho sin responder. */
  private beat(): void {
    const now = Date.now();
    for (const g of this.guests) {
      if (!g.connected) continue;
      if (now - g.lastSeen > TIMEOUT_MS) {
        const stale = g.conn;
        this.drop(stale);
        stale.close(); // así el invitado se entera y reconecta con una conexión nueva
        continue;
      }
      g.conn.send({ t: 'ping' } satisfies ToGuest);
    }
  }

  private open(attempt = 0): void {
    const peer = new Peer(PREFIX + this.code, { debug: 0 });
    this.peer = peer;
    peer.on('open', () => {
      this.status = 'open';
      this.changed();
    });
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('error', (err: { type: string; message: string }) => {
      if (err.type === 'unavailable-id' && attempt < 5) {
        peer.destroy();
        this.code = newRoomCode();
        this.open(attempt + 1);
        return;
      }
      if (err.type === 'peer-unavailable') return; // un invitado que se fue
      this.status = 'error';
      this.error = peerErrorText(err.type, err.message);
      this.changed();
    });
    peer.on('disconnected', () => {
      if (!peer.destroyed) peer.reconnect();
    });
  }

  /** Jugadores en la sala de espera (anfitrión + invitados conectados). */
  get lobby(): LobbySeat[] {
    return [
      { name: this.hostName, kind: 'host', connected: true },
      ...this.guests.filter((g) => this.started || g.connected).map((g) => ({ name: g.name, kind: 'guest' as const, connected: g.connected })),
    ];
  }

  get waitingGuests(): number {
    return this.guests.filter((g) => g.connected).length;
  }

  private accept(conn: DataConnection): void {
    conn.on('data', (raw) => this.receive(conn, raw as ToHost));
    conn.on('close', () => this.drop(conn));
    conn.on('error', () => this.drop(conn));
  }

  private receive(conn: DataConnection, msg: ToHost): void {
    const known = this.guests.find((x) => x.conn === conn);
    if (known) known.lastSeen = Date.now();
    if (msg.t === 'ping') return;
    if (msg.t === 'hello') {
      const name = String(msg.name || '').trim().slice(0, 14) || 'Invitado';
      this.hello(conn, name, String(msg.token || '').slice(0, 64));
      return;
    }
    if (msg.t === 'action') {
      const g = this.guests.find((x) => x.conn === conn);
      if (!g || !g.connected || g.seat === null) return;
      const err = this.onAction(g.seat, msg.action);
      if (err) conn.send({ t: 'error', message: err } satisfies ToGuest);
    }
  }

  /** Alguien entra a la sala: vuelve a su asiento, se suma a la espera o toma el asiento de un bot. */
  private hello(conn: DataConnection, name: string, token: string): void {
    const now = Date.now();
    // ¿Vuelve alguien? Primero por ficha (misma pestaña: recargó o se le cortó, aunque
    // aún no lo hayamos dado por caído); si no, por nombre, si su asiento quedó libre
    // (entró desde otro dispositivo).
    const back =
      (token ? this.guests.find((g) => g.token === token) : undefined) ??
      this.guests.find((g) => !g.connected && g.seat !== null && sameName(g.name, name));
    if (back) {
      const old = back.conn;
      const wasConnected = back.connected;
      back.conn = conn;
      back.token = token || back.token;
      back.connected = true;
      back.lastSeen = now;
      if (wasConnected && old !== conn) old.close(); // la conexión vieja ya no sirve
      if (this.started && back.seat !== null) {
        if (!wasConnected) this.onSeatConnection(back.seat, true);
        if (this.lastState) this.sendState(back, this.lastState);
      }
      this.broadcastLobby();
      return;
    }

    if (1 + this.guests.length >= MAX_PLAYERS) {
      conn.send({ t: 'kick', message: 'La sala está llena (máximo 6 jugadores).' } satisfies ToGuest);
      return;
    }
    if (!this.started) {
      this.guests.push({ conn, name: this.freeName(name), token, seat: null, connected: true, lastSeen: now });
      this.broadcastLobby();
      return;
    }
    // Partida en curso: alguien nuevo.
    if (this.nameTaken(name)) {
      conn.send({
        t: 'kick',
        message: `Ya hay alguien llamado ${name} en la mesa. Si eres tú, espera unos segundos y reintenta; si no, entra con otro nombre.`,
      } satisfies ToGuest);
      return;
    }
    const reserved = [this.hostSeat, ...this.guests.flatMap((g) => (g.seat === null ? [] : [g.seat]))];
    const guest: Guest = { conn, name, token, seat: null, connected: true, lastSeen: now };
    this.guests.push(guest);
    // Toma el asiento de un bot vivo; si no queda ninguno, espera la revancha en la sala.
    // La partida con su nombre le llega en el siguiente reparto de estado.
    guest.seat = this.claimSeat(name, reserved);
    this.broadcastLobby();
  }

  private nameTaken(name: string): boolean {
    return sameName(this.hostName, name) || this.guests.some((g) => sameName(g.name, name));
  }

  /** En la sala de espera, dos con el mismo nombre se distinguen con un número. */
  private freeName(name: string): string {
    if (!this.nameTaken(name)) return name;
    for (let i = 2; ; i++) {
      const candidate = `${name.slice(0, 11)} ${i}`;
      if (!this.nameTaken(candidate)) return candidate;
    }
  }

  private drop(conn: DataConnection): void {
    const g = this.guests.find((x) => x.conn === conn);
    if (!g || !g.connected) return;
    g.connected = false;
    // Sin asiento no hay nada que guardarle: sale de la lista.
    if (!this.started || g.seat === null) this.guests = this.guests.filter((x) => x !== g);
    else this.onSeatConnection(g.seat, false);
    this.broadcastLobby();
  }

  private broadcastLobby(): void {
    const msg: ToGuest = { t: 'lobby', seats: this.lobby, started: this.started };
    for (const g of this.guests) if (g.connected) g.conn.send(msg);
    this.changed();
  }

  /** Reparte asientos al azar entre anfitrión, invitados y bots. Devuelve la lista de jugadores lista para createGame. */
  start(total: number): SeatSetup[] {
    this.started = true;
    const present = this.guests.filter((g) => g.connected).slice(0, 5);
    this.guests = present;
    return this.assignSeats(total);
  }

  /** Re-aleatoriza posiciones para una revancha conservando los invitados de la sala. */
  reshuffle(total: number): SeatSetup[] {
    return this.assignSeats(total);
  }

  private assignSeats(total: number): SeatSetup[] {
    const humanCount = 1 + this.guests.length;
    const n = Math.max(2, Math.min(6, Math.max(total, humanCount)));
    type Entry = { kind: 'host'; name: string } | { kind: 'guest'; guest: Guest } | { kind: 'bot'; name: string };
    const entries: Entry[] = [
      { kind: 'host', name: this.hostName },
      ...this.guests.map((guest): Entry => ({ kind: 'guest', guest })),
      ...Array.from({ length: Math.max(0, n - humanCount) }, (_, i): Entry => ({ kind: 'bot', name: `Bot ${humanCount + i + 1}` })),
    ];
    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }
    const players: SeatSetup[] = entries.map((e, seat) => {
      if (e.kind === 'host') {
        this.hostSeat = seat;
        return { name: e.name, isBot: false };
      }
      if (e.kind === 'guest') {
        e.guest.seat = seat;
        return { name: e.guest.name, isBot: !e.guest.connected };
      }
      return { name: e.name, isBot: true };
    });
    this.changed();
    return players;
  }

  private sendState(g: Guest, state: GameState): void {
    if (g.connected && g.seat !== null) g.conn.send({ t: 'state', seat: g.seat, state: redactFor(state, g.seat) } satisfies ToGuest);
  }

  broadcastState(state: GameState): void {
    this.lastState = state;
    for (const g of this.guests) this.sendState(g, state);
  }

  isConnected(seat: PlayerId): boolean {
    return seat === this.hostSeat || this.guests.some((g) => g.seat === seat && g.connected);
  }

  close(): void {
    window.clearInterval(this.heartbeat);
    for (const g of this.guests) {
      if (!g.connected) continue;
      // Avisa para que el invitado no se quede intentando reconectar.
      g.conn.send({ t: 'kick', message: 'El anfitrión cerró la sala.' } satisfies ToGuest);
      g.conn.close({ flush: true });
    }
    const peer = this.peer;
    window.setTimeout(() => peer?.destroy(), 500);
  }
}

// ------------------------------------------------------------------ invitado
//  Si se corta la conexión con el anfitrión, el invitado pasa a 'reconnecting' y
//  reintenta solo cada RETRY_MS (con su ficha, así recupera su asiento). Tras
//  GIVE_UP_MS queda 'closed' y la pantalla ofrece "Reintentar".

export class GuestLink extends Observable {
  status: 'connecting' | 'lobby' | 'playing' | 'reconnecting' | 'error' | 'closed' = 'connecting';
  error = '';
  seats: LobbySeat[] = [];
  /** Hay una partida en curso (si no tengo estado, entro en la revancha). */
  started = false;
  seat: PlayerId = 0;
  state: GameState | null = null;
  lastError: { id: number; text: string } | null = null;
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private token = guestToken();
  private errId = 0;
  private lastSeen = Date.now();
  private heartbeat = 0;
  private joined = false; // el anfitrión ya nos aceptó alguna vez
  private lostAt = 0;
  private attemptAt = 0;
  private ended = false;

  constructor(
    public code: string,
    public name: string,
  ) {
    super();
    this.attempt();
    this.heartbeat = window.setInterval(() => this.tick(), PING_MS);
  }

  /** Latido: avisa que seguimos, detecta silencios y programa los reintentos. */
  private tick(): void {
    const now = Date.now();
    if (this.status === 'connecting') {
      if (now - this.attemptAt > CONNECT_MS) this.fail('No pude conectar con el anfitrión. Revisa el link e intenta de nuevo.');
      return;
    }
    if (this.status === 'reconnecting') {
      if (now - this.lostAt > GIVE_UP_MS) {
        this.teardown();
        this.status = 'closed';
        this.error = 'No pude volver a conectar con el anfitrión.';
        this.changed();
      } else if (now - this.attemptAt > RETRY_MS) this.attempt();
      return;
    }
    if (this.status !== 'lobby' && this.status !== 'playing') return;
    if (now - this.lastSeen > TIMEOUT_MS) {
      this.lost();
      return;
    }
    if (this.conn?.open) this.conn.send({ t: 'ping' } satisfies ToHost);
  }

  /** Un intento de conexión desde cero: peer nuevo con el servidor de salas y canal al anfitrión. */
  private attempt(): void {
    this.teardown();
    this.attemptAt = Date.now();
    const peer = new Peer({ debug: 0 });
    this.peer = peer;
    peer.on('open', () => {
      if (peer === this.peer) this.connect(peer);
    });
    peer.on('disconnected', () => {
      if (peer === this.peer && !peer.destroyed) peer.reconnect();
    });
    peer.on('error', (err: { type: string; message: string }) => {
      if (peer === this.peer) this.peerError(peerErrorText(err.type, err.message));
    });
  }

  private connect(peer: Peer): void {
    const conn = peer.connect(PREFIX + this.code, { reliable: true });
    this.conn = conn;
    conn.on('open', () => {
      if (conn !== this.conn) return;
      this.lastSeen = Date.now();
      conn.send({ t: 'hello', name: this.name, token: this.token } satisfies ToHost);
    });
    conn.on('data', (raw) => {
      if (conn === this.conn) this.receive(raw as ToGuest);
    });
    conn.on('close', () => {
      if (conn === this.conn) this.lost();
    });
    conn.on('error', () => {
      if (conn === this.conn) this.lost();
    });
  }

  /** Suelta el peer y la conexión actuales sin disparar reconexiones. */
  private teardown(): void {
    const { peer, conn } = this;
    this.peer = null;
    this.conn = null;
    conn?.close();
    peer?.destroy();
  }

  /** Se cortó la conexión con el anfitrión: empieza a reintentar. */
  private lost(): void {
    if (this.ended || this.status === 'error' || this.status === 'closed' || this.status === 'reconnecting') return;
    if (this.status === 'connecting') {
      this.fail('Se cortó la conexión con el anfitrión.');
      return;
    }
    this.status = 'reconnecting';
    this.lostAt = Date.now();
    this.changed();
    this.attempt();
  }

  private peerError(text: string): void {
    if (this.status === 'connecting') this.fail(text);
    else if (this.status === 'reconnecting') this.error = text; // el latido vuelve a intentar
    else if (!this.conn?.open) this.lost();
    // Con el canal al anfitrión abierto, un fallo del servidor de salas no corta la partida.
  }

  private receive(msg: ToGuest): void {
    this.lastSeen = Date.now();
    if (msg.t === 'kick') {
      this.fail(msg.message);
      return;
    }
    // Cualquier respuesta del anfitrión confirma que nos aceptó.
    let changed = false;
    if (this.status === 'connecting' || this.status === 'reconnecting') {
      this.joined = true;
      this.error = '';
      this.status = this.state ? 'playing' : 'lobby';
      changed = true;
    }
    switch (msg.t) {
      case 'ping':
        if (changed) this.changed();
        return;
      case 'lobby':
        this.seats = msg.seats;
        this.started = msg.started;
        break;
      case 'state':
        this.seat = msg.seat;
        this.state = msg.state;
        this.status = 'playing';
        break;
      case 'error':
        this.lastError = { id: ++this.errId, text: msg.message };
        break;
    }
    this.changed();
  }

  private fail(text: string): void {
    this.teardown();
    this.status = 'error';
    this.error = text;
    this.changed();
  }

  /** Botón "Reintentar": vuelve a buscar al anfitrión. */
  retry(): void {
    if (this.ended) return;
    this.status = this.joined ? 'reconnecting' : 'connecting';
    this.error = '';
    this.lostAt = Date.now();
    this.changed();
    this.attempt();
  }

  send(action: Action): void {
    if (this.conn?.open) this.conn.send({ t: 'action', action } satisfies ToHost);
  }

  close(): void {
    this.ended = true;
    window.clearInterval(this.heartbeat);
    this.teardown();
  }
}
