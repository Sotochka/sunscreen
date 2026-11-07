import { Show } from 'solid-js';
import { t } from '../../../shared/i18n';
import {
  refreshSession,
  session,
  sessionError,
  sessionLoading,
} from './session';

import { ErrorBox } from '../../components/ui/ErrorBox';
function AccessScreen() {
  const title = () =>
    session()?.status === 'rejected'
      ? t('Request rejected')
      : session()?.status === 'revoked'
        ? t('Access revoked')
        : t('Pending approval');
  const description = () =>
    session()?.status === 'rejected'
      ? t('Your request was rejected. Contact the owner.')
      : session()?.status === 'revoked'
        ? t('Your access was revoked. Contact the owner.')
        : t('Your request is waiting for the owner.');
  return (
    <section class="access-screen settings-card" aria-busy={sessionLoading()}>
      <span class="eyebrow">{t('FAMILY TABLE')}</span>
      <Show
        when={!sessionLoading()}
        fallback={<p role="status">{t('Checking access…')}</p>}
      >
        <Show
          when={!sessionError()}
          fallback={
            <>
              <h1>{t('Please sign in through family access.')}</h1>
              <ErrorBox error={sessionError()} />
              <a class="button primary" href="/">
                {t('Sign in again')}
              </a>
            </>
          }
        >
          <h1>{title()}</h1>
          <p>{description()}</p>
          <p class="muted">{session()?.email}</p>
        </Show>
      </Show>
      <div class="access-actions">
        <button
          class="button secondary"
          disabled={sessionLoading()}
          onClick={() => refreshSession(session()?.status === 'unregistered')}
        >
          {t('Refresh status')}
        </button>
        <a class="button secondary" href="/cdn-cgi/access/logout">
          {t('Sign out')}
        </a>
      </div>
    </section>
  );
}

export { AccessScreen };
