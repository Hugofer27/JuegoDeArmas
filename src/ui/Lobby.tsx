// Salas online: el anfitrión comparte un link; el invitado lo abre, pone su nombre y espera.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { audio } from './audio/audio';
import { characterOf, SEAT_COLORS } from './components';
import { LangToggle, translateError, useT } from './i18n';
import { Sprite } from './pixel/Sprite';
import { roomLink, useRoom, type GuestLink, type HostRoom, type LobbySeat } from '../net/room';

const NAME_KEY = 'armas.name';
export const savedName = () => localStorage.getItem(NAME_KEY) || '';

function SeatList({ seats, total }: { seats: LobbySeat[]; total: number }) {
  const { t } = useT();
  return (
    <div className="lobby__seats">
      {Array.from({ length: total }, (_, i) => {
        const s = seats[i];
        return (
          <div key={i} className={`lobby__seat${s ? '' : ' is-bot'}`} style={{ '--seat': SEAT_COLORS[i] } as CSSProperties}>
            <Sprite name={characterOf(i)} scale={3} className={s ? 'idle' : ''} />
            <span className="lobby__name">{s ? s.name : `Bot ${i + 1}`}</span>
            <span className="lobby__kind">
              {s ? (s.kind === 'host' ? t.hostRole : s.connected ? t.connected : t.disconnected) : t.bot}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ anfitrión

export function HostLobby({ room, onStart, onExit }: { room: HostRoom; onStart: (total: number) => void; onExit: () => void }) {
  useRoom(room);
  const { lang, t } = useT();
  const [total, setTotal] = useState(4);
  const [copied, setCopied] = useState(false);
  const humans = room.lobby.length;
  const count = Math.max(total, humans);
  const link = roomLink(room.code);

  const copy = async () => {
    audio.play('click');
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt(t.copyLinkPrompt, link);
    }
  };

  return (
    <div className="setup">
      <div className="setup__panel lobby">
        <div className="setup__lang">
          <LangToggle />
        </div>
        <h1 className="title title--small">{t.onlineRoom}</h1>
        {room.status === 'opening' && <p className="setup__sub">{t.openingRoom}</p>}
        {room.status === 'error' && (
          <>
            <p className="lobby__error">{translateError(room.error, lang)}</p>
            <button className="btn" onClick={onExit}>
              {t.back}
            </button>
          </>
        )}
        {room.status === 'open' && (
          <>
            <div className="lobby__code">
              <span>{t.code}</span>
              <b>{room.code}</b>
            </div>
            <p className="setup__sub">{t.shareLinkHint}</p>
            <div className="lobby__link">
              <input value={link} readOnly onFocus={(e) => e.target.select()} aria-label={t.roomLinkAria} />
              <button className="btn btn--small btn--gold" onClick={copy}>
                {copied ? t.copied : t.copyLink}
              </button>
            </div>

            <div className="setup__field">
              <span className="setup__label">{t.fighters}</span>
              <div className="seg">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    className={n === count ? 'is-on' : ''}
                    disabled={n < humans}
                    onClick={() => {
                      audio.play('click');
                      setTotal(n);
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <SeatList seats={room.lobby} total={count} />
            <p className="setup__hint">
              {humans === 1 ? t.waitingGuests : t.guestsInRoom(humans - 1)}
              {t.botsFillSeats}
            </p>
            <div className="setup__go">
              <button
                className="btn btn--big btn--gold"
                onClick={() => {
                  audio.unlock();
                  audio.play('turnYou');
                  onStart(count);
                }}
              >
                {t.playLocal}
              </button>
              <button className="btn btn--small" onClick={onExit}>
                {t.closeRoom}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ invitado

export function JoinScreen({
  code,
  autoName,
  onJoin,
  onExit,
}: {
  code: string;
  /** Nombre con el que esta pestaña ya estaba en la sala: entra solo (recargó la página). */
  autoName?: string | null;
  onJoin: (name: string) => void;
  onExit: () => void;
}) {
  const { t } = useT();
  const [name, setName] = useState(autoName || savedName());
  const autoJoined = useRef(false);
  useEffect(() => {
    if (!autoName || autoJoined.current) return; // el ref evita entrar dos veces (StrictMode)
    autoJoined.current = true;
    onJoin(autoName);
  }, [autoName, onJoin]);
  const go = () => {
    const n = name.trim() || t.guestDefault;
    localStorage.setItem(NAME_KEY, n);
    audio.unlock();
    audio.play('click');
    onJoin(n);
  };
  return (
    <div className="setup">
      <div className="setup__panel lobby">
        <div className="setup__lang">
          <LangToggle />
        </div>
        <h1 className="title title--small">{t.invitedTitle}</h1>
        <div className="lobby__code">
          <span>{t.room}</span>
          <b>{code}</b>
        </div>
        <label className="lobby__namefield">
          <span className="setup__label">{t.yourName}</span>
          <input
            value={name}
            maxLength={14}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && go()}
            placeholder={t.namePlaceholder}
          />
        </label>
        <div className="setup__go">
          <button className="btn btn--big btn--gold" onClick={go}>
            {t.join}
          </button>
          <button className="btn btn--small" onClick={onExit}>
            {t.goMenu}
          </button>
        </div>
      </div>
    </div>
  );
}

export function GuestLobby({ link, onExit, onRename }: { link: GuestLink; onExit: () => void; onRename: () => void }) {
  useRoom(link);
  const { lang, t } = useT();
  const host = link.seats[0]?.name ?? t.hostDefault;
  const failed = link.status === 'error' || link.status === 'closed';
  return (
    <div className="setup">
      <div className="setup__panel lobby">
        <div className="setup__lang">
          <LangToggle />
        </div>
        <h1 className="title title--small">{t.roomCode(link.code)}</h1>
        {link.status === 'connecting' && <p className="setup__sub">{t.joiningRoom}</p>}
        {link.status === 'reconnecting' && <p className="setup__sub">{t.reconnecting}</p>}
        {failed && <p className="lobby__error">{translateError(link.error, lang)}</p>}
        {link.status === 'lobby' && (
          <>
            <p className="setup__sub">{link.started ? t.waitingNextMatch(host) : t.waitingHost(host)}</p>
            <SeatList seats={link.seats} total={Math.max(link.seats.length, 2)} />
          </>
        )}
        <div className="setup__go">
          {failed && (
            <button
              className="btn btn--gold"
              onClick={() => {
                audio.play('click');
                link.retry();
              }}
            >
              {t.retry}
            </button>
          )}
          {failed && (
            <button className="btn btn--small" onClick={onRename}>
              {t.changeName}
            </button>
          )}
          <button className="btn btn--small" onClick={onExit}>
            {t.leave}
          </button>
        </div>
      </div>
    </div>
  );
}
