import { createSignal, Show } from 'solid-js';
import { t } from '../../shared/i18n';
import { dateKey } from '../../shared/model';
import { api } from '../lib/api';
import { session } from '../modules/access/session';
import { Members } from '../modules/members/components/Members';

import { ErrorBox } from '../components/ui/ErrorBox';
import { Icon } from '../components/ui/Icon';
import { toast } from '../components/ui/notifications';
function SettingsPage() {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  async function download() {
    setBusy(true);
    setError('');
    try {
      const data = await api('/export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `family-table-${dateKey(new Date())}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t('Your family collection, safely packed.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section class="page-heading">
        <div>
          <span class="eyebrow">{t('A HOME FOR OUR FAMILY’S FAVORITES.')}</span>
          <h1>
            {t('Our little kitchen')}
            <span class="accent-dot">.</span>
          </h1>
          <p>{t('The shared space behind the meals we love.')}</p>
        </div>
      </section>

      <Show when={session()?.role === 'owner'}>
        <Members />
      </Show>
      <div class="settings-grid">
        <section class="settings-card">
          <span class="settings-symbol">⌂</span>
          <h2>{t('One family. One table.')}</h2>
          <p>
            {t(
              'Recipes and meal plans are shared with everyone in this household.',
            )}
          </p>
          <dl>
            <dt>{t('Household')}</dt>
            <dd>{session()?.household ?? t('Our family')}</dd>
            <dt>{t('Signed in as')}</dt>
            <dd>{session()?.email ?? t('Checking access…')}</dd>
            <dt>{t('Week starts')}</dt>
            <dd>{t('Monday')}</dd>
          </dl>
          <Show when={session()?.development}>
            <p class="local-note">
              {t(
                'You’re in the local development kitchen. Production API access stays locked until family sign-in is configured.',
              )}
            </p>
          </Show>
          <Show when={session() && !session()?.development}>
            <a class="button secondary" href="/cdn-cgi/access/logout">
              {t('Sign out')}
            </a>
          </Show>
        </section>
        <section class="settings-card">
          <span class="settings-symbol">↗</span>
          <h2>{t('Your recipes belong to you.')}</h2>
          <p>
            {t(
              'Download all recipes, including archived favorites, and your meal plans as a JSON file. Keep a copy somewhere safe.',
            )}
          </p>
          <ErrorBox error={error()} />
          <button
            class="button primary"
            disabled={busy() || !session()}
            onClick={download}
          >
            <Icon name="download" size={18} />
            {busy() ? t('Packing up…') : t('Export family collection')}
          </button>
          <small class="muted">
            {t('Export format v1 · Import is not available yet.')}
          </small>
        </section>
      </div>
    </>
  );
}

export { SettingsPage };
