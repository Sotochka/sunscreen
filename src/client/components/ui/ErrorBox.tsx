import { Show } from 'solid-js';
import { t } from '../../../shared/i18n';

function ErrorBox(props: { error: unknown; retry?: () => void }) {
  return (
    <Show when={props.error}>
      <div class="error" role="alert">
        {props.error instanceof Error
          ? props.error.message
          : String(props.error)}{' '}
        <Show when={props.retry}>
          <button class="text-button" onClick={props.retry}>
            {t('Try again')}
          </button>
        </Show>
      </div>
    </Show>
  );
}

export { ErrorBox };
