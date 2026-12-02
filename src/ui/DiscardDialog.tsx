import { useEffect, useRef } from 'react';
import type { CardInstance } from '../engine';
import { CardView } from './components';
import { useT } from './i18n';

export function DiscardDialog({ cards, onClose }: { cards: CardInstance[]; onClose: () => void }) {
  const { t } = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="discard-dialog"
      aria-labelledby="discard-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="discard-dialog__panel">
        <header className="discard-dialog__header">
          <h2 id="discard-title">{t.discardPile} · {cards.length} {t.cards(cards.length)}</h2>
          <button type="button" className="btn btn--small" onClick={close}>{t.close}</button>
        </header>
        {cards.length > 0 ? (
          <>
            <p>{t.discardOrder}</p>
            <ul className="discard-dialog__cards" role="list">
              {cards.slice().reverse().map((card) => (
                <li key={card.uid}><CardView defId={card.defId} /></li>
              ))}
            </ul>
          </>
        ) : <p>{t.discardEmpty}</p>}
      </div>
    </dialog>
  );
}
