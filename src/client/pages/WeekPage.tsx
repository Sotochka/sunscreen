import { A } from '@solidjs/router';
import { createResource, createSignal, For, Show } from 'solid-js';
import {
  addMealLabel,
  copiedMealsLabel,
  editMealLabel,
  locale,
  mealLabels,
  servingsLabel,
  t,
} from '../../shared/i18n';
import {
  addDays,
  dateKey,
  monday,
  type Meal,
  type MenuEntry,
  type Recipe,
} from '../../shared/model';
import { api } from '../lib/api';

import { ErrorBox } from '../components/ui/ErrorBox';
import { Icon } from '../components/ui/Icon';
import { toast } from '../components/ui/notifications';
import { MealEditor } from '../modules/menu/components/MealEditor';
import { RecipeDetail } from '../modules/recipes/components/RecipeDetail';
import { RecipeEditor } from '../modules/recipes/components/RecipeEditor';
function WeekPage() {
  const [start, setStart] = createSignal(monday(new Date()));
  const [menuError, setMenuError] = createSignal<unknown>();
  const [menu, { refetch }] = createResource(
    () => dateKey(start()),
    async (s) => {
      setMenuError(undefined);
      try {
        return await api<MenuEntry[]>(
          `/menu?start=${s}&end=${dateKey(addDays(new Date(`${s}T12:00:00`), 6))}`,
        );
      } catch (error) {
        setMenuError(error);
        return [];
      }
    },
  );
  const [editor, setEditor] = createSignal<{
    date: string;
    meal: Meal;
    entry?: MenuEntry;
  }>();
  const [detail, setDetail] = createSignal<Recipe>();
  const [editRecipe, setEditRecipe] = createSignal<Recipe>();
  const [copying, setCopying] = createSignal(false);
  const [error, setError] = createSignal('');
  const days = () => Array.from({ length: 7 }, (_, i) => addDays(start(), i));
  const range = () =>
    `${start().toLocaleDateString(locale, { month: 'long', day: 'numeric' })} – ${addDays(start(), 6).toLocaleDateString(locale, { month: 'long', day: 'numeric' })}`;
  const entries = (date: Date, meal: Meal) =>
    (menu() ?? []).filter((m) => m.date === dateKey(date) && m.meal === meal);
  async function copy() {
    setCopying(true);
    setError('');
    try {
      const r = await api<{ count: number }>('/menu/copy', {
        method: 'POST',
        body: { start: dateKey(start()) },
      });
      await refetch();
      toast(copiedMealsLabel(r.count));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCopying(false);
    }
  }
  return (
    <>
      <section class="page-heading">
        <div>
          <span class="eyebrow">
            {t('A LITTLE PLANNING. MORE TIME TOGETHER.')}
          </span>
          <h1>
            {t('Good things this week')}
            <span class="accent-dot">.</span>
          </h1>
          <p>
            {t(
              'A place for family favorites, something new, and the occasional takeaway.',
            )}
          </p>
        </div>
        <A class="button secondary" href="/recipes">
          <Icon name="book" size={18} />
          {t('Browse recipes')}
        </A>
      </section>
      <div class="week-toolbar">
        <div class="week-controls">
          <button
            class="icon-button previous"
            aria-label={t('Previous week')}
            onClick={() => setStart((s) => addDays(s, -7))}
          >
            <Icon name="arrow" />
          </button>
          <div>
            <h2>{range()}</h2>
            <span>
              {start().getFullYear()} ·{' '}
              {dateKey(start()) === dateKey(monday(new Date()))
                ? t('This week')
                : t('Our family menu')}
            </span>
          </div>
          <button
            class="icon-button"
            aria-label={t('Next week')}
            onClick={() => setStart((s) => addDays(s, 7))}
          >
            <Icon name="arrow" />
          </button>
          <button
            class="text-button today-button"
            onClick={() => setStart(monday(new Date()))}
          >
            {t('Today')}
          </button>
        </div>
        <button
          class="button secondary small"
          disabled={
            copying() || menu.loading || !!menuError() || !!menu()?.length
          }
          onClick={copy}
        >
          <Icon name="copy" size={16} />
          {copying() ? t('Copying…') : t('Copy last week')}
        </button>
      </div>
      <ErrorBox error={error()} />
      <ErrorBox error={menuError()} retry={() => refetch()} />
      <Show when={menu.loading}>
        <div class="loading-line" role="status">
          {t('Setting the table…')}
        </div>
      </Show>
      <div class="week-grid" aria-busy={menu.loading}>
        <For each={days()}>
          {(day) => (
            <section
              class="day-column"
              classList={{ 'is-today': dateKey(day) === dateKey(new Date()) }}
            >
              <header>
                <span>
                  {day.toLocaleDateString(locale, { weekday: 'short' })}
                </span>
                <strong>{day.getDate()}</strong>
                <Show when={dateKey(day) === dateKey(new Date())}>
                  <i />
                </Show>
              </header>
              <For each={['breakfast', 'lunch', 'dinner'] as Meal[]}>
                {(meal) => (
                  <div class="meal-slot">
                    <h3>
                      {mealLabels[meal]}
                      <button
                        aria-label={addMealLabel(meal, day)}
                        disabled={menu.loading || !!menuError()}
                        onClick={() => setEditor({ date: dateKey(day), meal })}
                      >
                        <Icon name="plus" size={15} />
                      </button>
                    </h3>
                    <For each={entries(day, meal)}>
                      {(entry) => (
                        <div
                          class={`planned-meal ${entry.recipe?.color ?? 'neutral'}`}
                        >
                          <button
                            class="meal-open"
                            onClick={() =>
                              entry.recipe
                                ? setDetail(entry.recipe)
                                : setEditor({
                                    date: entry.date,
                                    meal: entry.meal,
                                    entry,
                                  })
                            }
                          >
                            <span>{entry.recipe?.emoji ?? '🍽️'}</span>
                            <strong>{entry.recipe?.title ?? entry.text}</strong>
                          </button>
                          <div>
                            <small>{servingsLabel(entry.servings)}</small>
                            <button
                              class="icon-button"
                              aria-label={editMealLabel(
                                entry.recipe?.title ?? entry.text,
                              )}
                              onClick={() =>
                                setEditor({
                                  date: entry.date,
                                  meal: entry.meal,
                                  entry,
                                })
                              }
                            >
                              <Icon name="edit" size={13} />
                            </button>
                          </div>
                        </div>
                      )}
                    </For>
                    <Show when={!entries(day, meal).length}>
                      <button
                        class="empty-meal"
                        disabled={menu.loading || !!menuError()}
                        onClick={() => setEditor({ date: dateKey(day), meal })}
                      >
                        <Icon name="plus" size={14} />
                        {t('Add a meal')}
                      </button>
                    </Show>
                  </div>
                )}
              </For>
            </section>
          )}
        </For>
      </div>
      <div class="week-bottom">
        <p>
          {t(
            '♡ A plan is just a starting point. Leave a little room for life.',
          )}
        </p>
        <A href="/recipes">
          {t('Find your next favorite')}
          <span>↗</span>
        </A>
      </div>
      <Show when={editor()} keyed>
        {(e) => (
          <MealEditor
            {...e}
            close={() => setEditor()}
            saved={() => {
              setEditor();
              void refetch();
            }}
          />
        )}
      </Show>
      <Show when={detail()} keyed>
        {(r) => (
          <RecipeDetail
            recipe={r}
            close={() => {
              setDetail();
              void refetch();
            }}
            edit={() => {
              setDetail();
              setEditRecipe(r);
            }}
          />
        )}
      </Show>
      <Show when={editRecipe()} keyed>
        {(r) => (
          <RecipeEditor
            recipe={r}
            close={() => setEditRecipe()}
            saved={() => {
              setEditRecipe();
              void refetch();
            }}
          />
        )}
      </Show>
    </>
  );
}

export { WeekPage };
