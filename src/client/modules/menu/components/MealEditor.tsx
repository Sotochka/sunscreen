import { createSignal, For, Show } from 'solid-js';
import { minuteLabel, servingsLabel, t } from '../../../../shared/i18n';
import { type Meal, type MenuEntry } from '../../../../shared/model';
import { api } from '../../../lib/api';

import { ErrorBox } from '../../../components/ui/ErrorBox';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import { toast } from '../../../components/ui/notifications';
import { recipes, recipesError, refreshRecipes } from '../../recipes/state';
function MealEditor(props: {
  date: string;
  meal: Meal;
  entry?: MenuEntry;
  close: () => void;
  saved: () => void;
}) {
  const [query, setQuery] = createSignal('');
  const [chosen, setChosen] = createSignal(props.entry?.recipeId ?? '');
  const [text, setText] = createSignal(props.entry?.text ?? '');
  const [date, setDate] = createSignal(props.date);
  const [meal, setMeal] = createSignal(props.meal);
  const [servings, setServings] = createSignal(props.entry?.servings ?? 4);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');
  async function save(e: SubmitEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (props.entry)
        await api(`/menu/${props.entry.id}`, {
          method: 'PATCH',
          body: {
            date: date(),
            meal: meal(),
            servings: servings(),
            version: props.entry.version,
          },
        });
      else
        await api('/menu', {
          method: 'POST',
          body: {
            date: date(),
            meal: meal(),
            servings: servings(),
            recipeId: chosen() || null,
            text: chosen() ? '' : text(),
          },
        });
      props.saved();
      toast(t('A little less “what’s for dinner?”'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!props.entry) return;
    setBusy(true);
    setError('');
    try {
      await api(`/menu/${props.entry.id}`, {
        method: 'DELETE',
        body: { version: props.entry.version },
      });
      props.saved();
      toast(t('Meal removed from the plan.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={props.entry ? t('A change of plans') : t('What sounds good?')}
      close={props.close}
    >
      <form class="recipe-form" onSubmit={save} noValidate>
        <div class="form-row">
          <label>
            {t('Day')}
            <input
              type="date"
              required
              value={date()}
              onInput={(e) => setDate(e.currentTarget.value)}
            />
          </label>
          <label>
            {t('Meal')}
            <select
              value={meal()}
              onChange={(e) => setMeal(e.currentTarget.value as Meal)}
            >
              <option value="breakfast">{t('Breakfast')}</option>
              <option value="lunch">{t('Lunch')}</option>
              <option value="dinner">{t('Dinner')}</option>
            </select>
          </label>
        </div>
        <Show
          when={!props.entry}
          fallback={
            <p class="selected-meal">
              {props.entry?.recipe?.emoji ?? '🍽️'}{' '}
              {props.entry?.recipe?.title ?? props.entry?.text}
            </p>
          }
        >
          <label>
            {t('Find a recipe')}
            <input
              type="search"
              placeholder={t('Search the family collection…')}
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
          </label>
          <div class="recipe-picker">
            <For
              each={(recipes() ?? []).filter((r) =>
                r.title.toLowerCase().includes(query().toLowerCase()),
              )}
            >
              {(r) => (
                <button
                  type="button"
                  classList={{ chosen: chosen() === r.id }}
                  onClick={() => {
                    setChosen(chosen() === r.id ? '' : r.id);
                    setServings(r.servings);
                  }}
                >
                  <span class={`mini-art ${r.color}`}>{r.emoji}</span>
                  <span>
                    {r.title}
                    <small>
                      {minuteLabel(r.minutes)} · {servingsLabel(r.servings)}
                    </small>
                  </span>
                  <Show when={chosen() === r.id}>
                    <Icon name="check" size={18} />
                  </Show>
                </button>
              )}
            </For>
          </div>
          <Show when={recipes.loading}>
            <p class="muted">{t('Loading recipes…')}</p>
          </Show>
          <ErrorBox error={recipesError()} retry={() => refreshRecipes()} />
          <label>
            {t('Or keep it simple')}
            <input
              placeholder={t('Leftovers, dinner out, a little improvisation…')}
              maxlength="200"
              disabled={!!chosen()}
              value={text()}
              onInput={(e) => setText(e.currentTarget.value)}
            />
          </label>
        </Show>
        <label>
          {t('Servings')}
          <input
            type="number"
            min="0.25"
            max="100"
            step="0.25"
            required
            value={servings()}
            onInput={(e) => setServings(e.currentTarget.valueAsNumber)}
          />
        </label>
        <ErrorBox error={error()} />
        <div class="modal-actions">
          <Show when={props.entry}>
            <button
              type="button"
              class="text-button danger"
              disabled={busy()}
              onClick={remove}
            >
              {t('Remove meal')}
            </button>
          </Show>
          <button type="button" class="button secondary" onClick={props.close}>
            {t('Cancel')}
          </button>
          <button
            class="button primary"
            disabled={busy() || (!props.entry && !chosen() && !text().trim())}
          >
            {busy()
              ? t('Saving…')
              : props.entry
                ? t('Save changes')
                : t('Add to our week')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export { MealEditor };
