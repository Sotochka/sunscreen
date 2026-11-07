import { createSignal, createUniqueId, For, Show } from 'solid-js';
import { locale, t } from '../../../../shared/i18n';

/** Tags remain part of the recipe; unchecking never changes another recipe. */
export function TagSelect(props: {
  value: string[];
  options: string[];
  onChange: (tags: string[]) => void;
}) {
  const id = createUniqueId();
  const [query, setQuery] = createSignal('');
  const [created, setCreated] = createSignal<string[]>([]);
  const options = () =>
    [...new Set([...props.options, ...props.value, ...created()])].sort(
      (a, b) => a.localeCompare(b, locale),
    );
  const normalized = (tag: string) => tag.trim().toLocaleLowerCase(locale);
  const existing = () =>
    options().find((tag) => normalized(tag) === normalized(query()));
  const visible = () =>
    options().filter((tag) => normalized(tag).includes(normalized(query())));
  const canAdd = () =>
    Boolean(query().trim()) &&
    query().trim().length <= 30 &&
    props.value.length < 12 &&
    (!existing() || !props.value.includes(existing()!));
  function toggle(tag: string) {
    if (props.value.includes(tag))
      props.onChange(props.value.filter((value) => value !== tag));
    else if (props.value.length < 12) props.onChange([...props.value, tag]);
  }
  function add() {
    if (!canAdd()) return;
    const tag = existing() ?? query().trim();
    if (!existing()) setCreated((tags) => [...tags, tag]);
    props.onChange([...props.value, tag]);
    setQuery('');
  }
  return (
    <fieldset class="tag-picker" aria-describedby={`${id}-hint`}>
      <legend>{t('Tags')}</legend>
      <p id={`${id}-hint`} class="tag-picker-hint">
        {t('Select tags or add your own.')} <span>{props.value.length}/12</span>
      </p>
      <Show when={props.value.length}>
        <ul class="selected-tags" aria-label={t('Selected tags')}>
          <For each={props.value}>
            {(tag) => (
              <li>
                <span>{tag}</span>
                <button
                  type="button"
                  aria-label={`${t('Remove tag')}: ${tag}`}
                  onClick={() => toggle(tag)}
                >
                  ×
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <label for={`${id}-input`} class="tag-picker-label">
        {t('Find or create a tag')}
      </label>
      <div class="tag-picker-create">
        <input
          id={`${id}-input`}
          type="text"
          maxlength="30"
          placeholder={t('Tag name')}
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          class="button secondary small"
          type="button"
          disabled={!canAdd()}
          onClick={add}
        >
          {existing() ? t('Select tag') : t('Add tag')}
        </button>
      </div>
      <div class="tag-options">
        <For each={visible()}>
          {(tag) => (
            <label class="tag-option">
              <input
                type="checkbox"
                checked={props.value.includes(tag)}
                disabled={
                  !props.value.includes(tag) && props.value.length >= 12
                }
                onChange={() => toggle(tag)}
              />
              <span>{tag}</span>
            </label>
          )}
        </For>
        <Show when={!visible().length}>
          <p class="tag-picker-hint">{t('No tags yet. Add your first tag.')}</p>
        </Show>
      </div>
      <Show when={props.value.length >= 12}>
        <p class="tag-picker-hint" role="status">
          {t('You can select up to 12 tags.')}
        </p>
      </Show>
    </fieldset>
  );
}
