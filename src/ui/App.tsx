import { useState } from 'react';
import { Setup, type MatchConfig } from './Setup';
import { GameScreen } from './GameScreen';
import { Gallery } from './Gallery';
import { Compendium } from './Compendium';
import { GuestLobby, HostLobby, JoinScreen } from './Lobby';
import { forgetRoom, GuestLink, HostRoom, rememberedName, rememberRoom, roomFromHash, useRoom } from '../net/room';
import type { NetMode } from './useMatch';

type Screen =
  | { k: 'setup' }
  | { k: 'gallery' }
  | { k: 'compendium' }
  | { k: 'join'; code: string; auto: string | null }
  | { k: 'host'; room: HostRoom; dev: boolean; deckCounts?: Record<string, number> }
  | { k: 'guest'; link: GuestLink }
  | { k: 'game'; config: MatchConfig; net: NetMode };

function clearHash() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

/** Invitado: sala de espera hasta que el anfitrión reparte la partida. */
function GuestFlow({ link, onExit, onRename }: { link: GuestLink; onExit: () => void; onRename: () => void }) {
  useRoom(link);
  if (!link.state) return <GuestLobby link={link} onExit={onExit} onRename={onRename} />;
  return (
    <GameScreen
      key={link.state.options.seed}
      config={{ id: link.state.options.seed, setup: { players: [] }, dev: false }}
      net={{ kind: 'guest', link }}
      onExit={onExit}
      onRematch={() => {}}
    />
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>(() => {
    const code = roomFromHash();
    // Si esta pestaña ya estaba en esa sala (recargó), vuelve sola con el mismo nombre.
    return code ? { k: 'join', code, auto: rememberedName(code) } : { k: 'setup' };
  });
  const toSetup = () => {
    clearHash();
    setScreen({ k: 'setup' });
  };

  switch (screen.k) {
    case 'gallery':
      return <Gallery onBack={toSetup} />;
    case 'compendium':
      return <Compendium onBack={toSetup} />;
    case 'join':
      return (
        <JoinScreen
          code={screen.code}
          autoName={screen.auto}
          onJoin={(name) => {
            rememberRoom(screen.code, name);
            setScreen({ k: 'guest', link: new GuestLink(screen.code, name) });
          }}
          onExit={toSetup}
        />
      );
    case 'guest':
      return (
        <GuestFlow
          link={screen.link}
          onExit={() => {
            forgetRoom();
            screen.link.close();
            toSetup();
          }}
          onRename={() => {
            forgetRoom();
            screen.link.close();
            setScreen({ k: 'join', code: screen.link.code, auto: null });
          }}
        />
      );
    case 'host':
      return (
        <HostLobby
          room={screen.room}
          onExit={() => {
            screen.room.close();
            toSetup();
          }}
          onStart={(total) => {
            const players = screen.room.start(total);
            setScreen({
              k: 'game',
              config: { id: Date.now(), setup: { players, deckCounts: screen.deckCounts }, dev: screen.dev },
              net: { kind: 'host', room: screen.room },
            });
          }}
        />
      );
    case 'game': {
      const { config, net } = screen;
      return (
        <GameScreen
          key={config.id}
          config={config}
          net={net}
          onExit={() => {
            if (net.kind === 'host') net.room.close();
            toSetup();
          }}
          onRematch={() => {
            const players = net.kind === 'host' ? net.room.reshuffle(config.setup.players.length) : config.setup.players;
            setScreen({
              k: 'game',
              net,
              config: { ...config, id: config.id + 1, setup: { ...config.setup, players, seed: undefined } },
            });
          }}
        />
      );
    }
    default:
      return (
        <Setup
          onStart={(config) => setScreen({ k: 'game', config, net: { kind: 'local' } })}
          onOnline={(hostName, dev, deckCounts) => setScreen({ k: 'host', room: new HostRoom(hostName), dev, deckCounts })}
          onGallery={() => setScreen({ k: 'gallery' })}
          onCompendium={() => setScreen({ k: 'compendium' })}
        />
      );
  }
}
