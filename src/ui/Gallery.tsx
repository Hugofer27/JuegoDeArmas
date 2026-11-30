// Galería de todo el arte pixel, para revisarlo y editarlo (src/ui/pixel/sprites.ts).

import { CARDS } from '../engine';
import { audio } from './audio/audio';
import { CardView } from './components';
import { LangToggle, useT } from './i18n';
import { Sprite } from './pixel/Sprite';
import { SPRITES } from './pixel/sprites';

export function Gallery({ onBack }: { onBack: () => void }) {
  const { t } = useT();
  return (
    <div className="gallery">
      <div className="gallery__head">
        <button
          className="btn btn--small"
          onClick={() => {
            audio.play('click');
            onBack();
          }}
        >
          {t.back}
        </button>
        <h2>{t.artTitle}</h2>
        <p>{t.artSub}</p>
        <div className="gallery__lang">
          <LangToggle />
        </div>
      </div>
      <div className="gallery__grid">
        {Object.keys(SPRITES)
          .filter((k) => k !== 'vacio')
          .map((name) => (
            <figure key={name} className="gallery__item">
              <Sprite name={name} scale={4} />
              <figcaption>{name}</figcaption>
            </figure>
          ))}
      </div>
      <h3 className="gallery__h">{t.cardsHeading}</h3>
      <div className="gallery__cards">
        {CARDS.map((c) => (
          <CardView key={c.id} defId={c.id} />
        ))}
      </div>
    </div>
  );
}
