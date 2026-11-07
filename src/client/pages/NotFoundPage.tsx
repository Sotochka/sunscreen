import { A } from '@solidjs/router';
import { t } from '../../shared/i18n';

function NotFound() {
  return (
    <div class="empty">
      <h1>{t('A little off the menu.')}</h1>
      <p>{t('We couldn’t find this page.')}</p>
      <A href="/" class="button primary">
        {t('Back to our week')}
      </A>
    </div>
  );
}
export { NotFound };
