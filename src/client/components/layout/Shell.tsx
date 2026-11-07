import { A, useLocation } from '@solidjs/router';
import { ErrorBoundary, onMount, Show, type JSX } from 'solid-js';
import { brandMonogram, familyInitial, t } from '../../../shared/i18n';
import { refreshSession, session } from '../../modules/access/session';

import { AccessScreen } from '../../modules/access/AccessScreen';
import { ThemeToggle } from '../../modules/theme/ThemeToggle';
import { ErrorBox } from '../ui/ErrorBox';
import { Icon } from '../ui/Icon';
import { notice } from '../ui/notifications';
function Shell(props: { children?: JSX.Element }) {
  onMount(() => {
    void refreshSession(true);
  });
  const location = useLocation();
  return (
    <>
      <header class="topbar">
        <A href="/" class="brand">
          <span class="brand-mark">
            {brandMonogram}
            <span>•</span>
          </span>
          <span>
            {t('family table')}
            <span class="brand-caption">
              {t('GOOD FOOD. BETTER TOGETHER.')}
            </span>
          </span>
        </A>
        <Show when={session()?.status === 'approved'}>
          <nav aria-label={t('Main navigation')}>
            <A href="/" end>
              <Icon name="calendar" />
              {t('Our week')}
            </A>
            <A href="/planning" aria-label="Планування">
              <Icon name="planning" />
              <span class="planning-nav-label">Планування</span>
            </A>
            <A href="/recipes">
              <Icon name="book" />
              {t('Recipes')}
            </A>
            <A href="/settings" aria-label={t('Settings')}>
              <Icon name="settings" />
              <span class="settings-label">{t('Settings')}</span>
            </A>
          </nav>
        </Show>
        <ThemeToggle />
        <span class="family-avatar" title={t('Our shared family space')}>
          {familyInitial}
          <span>♡</span>
        </span>
      </header>
      <main>
        <ErrorBoundary
          fallback={(error, reset) => (
            <div class="empty">
              <h1>{t('A little pause in the kitchen.')}</h1>
              <ErrorBox error={error} />
              <button class="button secondary" onClick={reset}>
                {t('Try again')}
              </button>
            </div>
          )}
        >
          <Show
            when={session()?.status === 'approved'}
            fallback={<AccessScreen />}
          >
            {props.children}
          </Show>
        </ErrorBoundary>
      </main>
      <footer>
        <span>{t('Made for the meals we share.')}</span>
        <span>
          <Show when={session()?.development}>
            {t('Local kitchen')}
            <span class="status-dot" />
          </Show>
          <Show when={!session()?.development && session()}>
            {t('Our private family table')}
            <span class="status-dot" />
          </Show>
        </span>
      </footer>
      <Show when={notice()}>
        <div class="toast" role="status">
          <Icon name="check" />
          {notice()}
        </div>
      </Show>
      <span class="sr-only" aria-live="polite">
        {location.pathname === '/planning'
          ? 'Планування'
          : location.pathname === '/recipes'
            ? t('Recipe library')
            : location.pathname === '/settings'
              ? t('Family settings')
              : t('Weekly menu')}
      </span>
    </>
  );
}

export { Shell };
