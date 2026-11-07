import { createEffect, onCleanup, type JSX } from 'solid-js';
import { t } from '../../../shared/i18n';

import { Icon } from './Icon';
function Modal(props: {
  title: string;
  close: () => void;
  children: JSX.Element;
  wide?: boolean;
}) {
  let dialog!: HTMLDialogElement;
  let previous: Element | null;
  createEffect(() => {
    previous = document.activeElement;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
  });
  onCleanup(() => {
    document.body.style.overflow = '';
    if (previous instanceof HTMLElement) previous.focus();
  });
  return (
    <dialog
      ref={dialog}
      classList={{ wide: props.wide }}
      aria-label={props.title}
      onCancel={props.close}
      onClick={(e) => {
        if (e.target === dialog) {
          const r = dialog.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            props.close();
        }
      }}
    >
      <div class="modal-heading">
        <div>
          <span class="eyebrow">{t('FAMILY TABLE')}</span>
          <h2>{props.title}</h2>
        </div>
        <button
          class="icon-button"
          aria-label={t('Close dialog')}
          onClick={props.close}
        >
          <Icon name="close" />
        </button>
      </div>
      {props.children}
    </dialog>
  );
}

export { Modal };
