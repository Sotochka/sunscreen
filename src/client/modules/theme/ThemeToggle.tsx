import { createSignal } from 'solid-js';
import { t } from '../../../shared/i18n';

import { Icon } from '../../components/ui/Icon';
function ThemeToggle() {
  const [dark, setDark] = createSignal(
    document.documentElement.dataset.theme === 'dark',
  );
  const action = () =>
    dark() ? t('Switch to light theme') : t('Switch to dark theme');
  function toggle() {
    const next = !dark();
    setDark(next);
    const theme = next ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', next ? '#1c211c' : '#faf9f5');
    try {
      localStorage.setItem('family-table-theme', theme);
    } catch {
      // Theme switching still works when browser storage is unavailable.
    }
  }
  return (
    <button
      class="icon-button theme-toggle"
      aria-label={t('Dark theme')}
      aria-pressed={dark()}
      title={action()}
      onClick={toggle}
    >
      <Icon name={dark() ? 'sun' : 'moon'} />
    </button>
  );
}

export { ThemeToggle };
