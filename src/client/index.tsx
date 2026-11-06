import {
  t,
  locale,
  validationMessage,
  mealLabels,
  colorLabels,
  servingsLabel,
  minuteLabel,
  favoriteLabel,
  ingredientLabel,
  addMealLabel,
  editMealLabel,
  copiedMealsLabel,
  recipeCountLabel,
  brandMonogram,
  familyInitial,
} from '../shared/i18n';
import { render } from 'solid-js/web';
import { A, Router, Route, useLocation } from '@solidjs/router';
import {
  createEffect,
  createResource,
  createSignal,
  createRoot,
  onMount,
  ErrorBoundary,
  For,
  Show,
  type JSX,
  onCleanup,
} from 'solid-js';
import { api } from './api';
import {
  session,
  sessionLoading,
  sessionError,
  refreshSession,
} from './session';
import { Members } from './Members';
import { TagSelect } from './TagSelect';
import {
  addDays,
  dateKey,
  monday,
  recipeSchema,
  scaledQuantity,
  filterRecipes,
  type RecipeFilter,
  type Meal,
  type MenuEntry,
  type Recipe,
  type RecipeInput,
} from '../shared/model';
import './styles.css';

function Icon(props: { name: string; size?: number }) {
  const paths: Record<string, JSX.Element> = {
    book: (
      <>
        <path d="M4 4h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v15h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4z" />
        <path d="M12 5v15" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2" />
      </>
    ),
    settings: (
      <>
        <path d="M4 7h16M4 17h16" />
        <circle cx="9" cy="7" r="3" />
        <circle cx="15" cy="17" r="3" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4" />
      </>
    ),
    heart: (
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    people: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 21v-3a6 6 0 0 1 12 0v3m2-17a3 3 0 0 1 0 6m2 11v-3a6 6 0 0 0-2-4" />
      </>
    ),
    arrow: <path d="m9 5 7 7-7 7" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    check: <path d="m5 12 4 4L19 6" />,
    copy: (
      <>
        <rect x="8" y="8" width="13" height="13" rx="2" />
        <path d="M16 8V3H3v13h5" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      </>
    ),
    edit: (
      <>
        <path d="m16 3 5 5L9 20l-6 1 1-6Z" />
        <path d="m13 6 5 5" />
      </>
    ),
  };
  return (
    <svg
      width={props.size ?? 20}
      height={props.size ?? 20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {paths[props.name] ?? paths.book}
    </svg>
  );
}
const { recipes, recipesError, refreshRecipes } = createRoot(() => {
  const [recipesError, setRecipesError] = createSignal<unknown>();
  const [recipes, { refetch: refreshRecipes, mutate }] = createResource(
    () => session()?.status === 'approved' && session()?.email,
    async () => {
      setRecipesError(undefined);
      try {
        return await api<Recipe[]>('/recipes');
      } catch (error) {
        setRecipesError(error);
        return [];
      }
    },
  );
  createEffect(() => {
    if (session()?.status !== 'approved') {
      mutate([]);
      setRecipesError(undefined);
    }
  });
  return { recipes, recipesError, refreshRecipes };
});
const [notice, setNotice] = createSignal('');
let noticeTimer: ReturnType<typeof setTimeout>;
function toast(message: string) {
  setNotice(message);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => setNotice(''), 5000);
}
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
        {location.pathname === '/recipes'
          ? t('Recipe library')
          : location.pathname === '/settings'
            ? t('Family settings')
            : t('Weekly menu')}
      </span>
    </>
  );
}
async function favorite(r: Recipe) {
  try {
    await api(`/recipes/${r.id}`, {
      method: 'PATCH',
      body: { version: r.version, favorite: !r.favorite },
    });
    await refreshRecipes();
  } catch (err) {
    toast((err as Error).message);
  }
}
function Art(props: {
  recipe: Pick<Recipe, 'emoji' | 'color'>;
  large?: boolean;
}) {
  return (
    <div
      class={`recipe-art ${props.recipe.color} ${props.large ? 'large' : ''}`}
    >
      <span class="art-circle" />
      <span class="art-dots">✳</span>
      <span class="food-emoji" aria-hidden="true">
        {props.recipe.emoji}
      </span>
      <span class="art-scribble">{t('made with love')}</span>
    </div>
  );
}
function RecipeCard(props: { recipe: Recipe; open: () => void }) {
  return (
    <article class="recipe-card">
      <button class="card-main" onClick={props.open}>
        <Art recipe={props.recipe} />
        <div class="card-body">
          <div class="card-tags">
            <For each={props.recipe.tags.slice(0, 2)}>
              {(tag) => <span>{tag}</span>}
            </For>
          </div>
          <h3>{props.recipe.title}</h3>
          <p>{props.recipe.description}</p>
          <div class="card-meta">
            <span>
              <Icon name="clock" size={15} />
              {props.recipe.minutes
                ? minuteLabel(props.recipe.minutes)
                : t('Take your time')}
            </span>
            <span>
              <Icon name="people" size={15} />
              {servingsLabel(props.recipe.servings)}
            </span>
          </div>
        </div>
      </button>
      <button
        class="favorite-button"
        classList={{ selected: props.recipe.favorite }}
        aria-label={favoriteLabel(props.recipe.favorite, props.recipe.title)}
        aria-pressed={props.recipe.favorite}
        onClick={() => favorite(props.recipe)}
      >
        <Icon name="heart" size={18} />
      </button>
    </article>
  );
}
const blank: RecipeInput = {
  title: '',
  description: '',
  servings: 4,
  minutes: 30,
  emoji: '🍝',
  color: 'peach',
  tags: [],
  ingredients: [{ name: '', quantity: null, unit: '' }],
  steps: [''],
  source: '',
};
function RecipeEditor(props: {
  recipe?: Recipe;
  close: () => void;
  saved: () => void;
}) {
  const [form, setForm] = createSignal<RecipeInput>(
    structuredClone(props.recipe ?? blank),
  );
  const [steps, setSteps] = createSignal(form().steps.join('\n'));
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  function field<K extends keyof RecipeInput>(key: K, value: RecipeInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = recipeSchema.parse({
        ...form(),
        steps: steps()
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await api(props.recipe ? `/recipes/${props.recipe.id}` : '/recipes', {
        method: props.recipe ? 'PUT' : 'POST',
        body: props.recipe
          ? { version: props.recipe.version, recipe: data }
          : data,
      });
      await refreshRecipes();
      toast(
        props.recipe
          ? t('Recipe updated. Ready for the next family dinner.')
          : t('A new recipe for the family collection.'),
      );
      props.saved();
    } catch (err) {
      setError(
        err instanceof Error && 'issues' in err
          ? validationMessage(
              err as unknown as { issues: { message: string }[] },
            )
          : err instanceof Error
            ? err.message
            : t('Could not save recipe.'),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        props.recipe
          ? t('A little recipe edit')
          : t('Something delicious to save')
      }
      close={props.close}
      wide
    >
      <form onSubmit={save} class="recipe-form" noValidate>
        <label>
          {t('Recipe name')}
          <input
            autofocus
            required
            maxlength="120"
            placeholder={t('e.g. Grandma’s Sunday pancakes')}
            value={form().title}
            onInput={(e) => field('title', e.currentTarget.value)}
          />
        </label>
        <label>
          {t('A little description')}
          <textarea
            rows="2"
            maxlength="1000"
            placeholder={t('What makes this one a keeper?')}
            value={form().description}
            onInput={(e) => field('description', e.currentTarget.value)}
          />
        </label>
        <div class="form-row">
          <label>
            {t('Servings')}
            <input
              required
              type="number"
              min="1"
              max="100"
              value={form().servings}
              onInput={(e) => field('servings', e.currentTarget.valueAsNumber)}
            />
          </label>
          <label>
            {t('Total minutes')}
            <input
              required
              type="number"
              min="0"
              max="1440"
              value={form().minutes}
              onInput={(e) => field('minutes', e.currentTarget.valueAsNumber)}
            />
          </label>
          <label>
            {t('Illustration')}
            <select
              value={form().emoji}
              onChange={(e) =>
                field('emoji', e.currentTarget.value as RecipeInput['emoji'])
              }
            >
              <For
                each={[
                  '🍝',
                  '🥗',
                  '🍲',
                  '🥞',
                  '🥘',
                  '🥪',
                  '🍰',
                  '🍳',
                  '🍜',
                  '🥔',
                ]}
              >
                {(v) => <option value={v}>{colorLabels[v] ?? v}</option>}
              </For>
            </select>
          </label>
        </div>
        <label>
          {t('Card color')}
          <select
            value={form().color}
            onChange={(e) =>
              field('color', e.currentTarget.value as RecipeInput['color'])
            }
          >
            <For
              each={['peach', 'green', 'yellow', 'pink', 'blue', 'lavender']}
            >
              {(v) => <option value={v}>{colorLabels[v] ?? v}</option>}
            </For>
          </select>
        </label>
        <TagSelect
          value={form().tags}
          options={(recipes() ?? []).flatMap((recipe) => recipe.tags)}
          onChange={(tags) => field('tags', tags)}
        />
        <div class="section-label">
          {t('Ingredients')}{' '}
          <button
            type="button"
            class="text-button"
            onClick={() =>
              field('ingredients', [
                ...form().ingredients,
                { name: '', quantity: null, unit: '' },
              ])
            }
          >
            {t('+ Add ingredient')}
          </button>
        </div>
        <div class="ingredient-head">
          <span>{t('Amount')}</span>
          <span>{t('Unit')}</span>
          <span>{t('Ingredient')}</span>
        </div>
        <For each={form().ingredients}>
          {(ing, i) => (
            <div class="ingredient-row">
              <input
                aria-label={ingredientLabel('quantity', i() + 1)}
                type="number"
                min="0.001"
                max="100000"
                step="any"
                placeholder="—"
                value={ing.quantity ?? ''}
                onInput={(e) => {
                  ing.quantity =
                    e.currentTarget.value === ''
                      ? null
                      : e.currentTarget.valueAsNumber;
                }}
              />
              <input
                aria-label={ingredientLabel('unit', i() + 1)}
                maxlength="30"
                placeholder="г, ст. л.…"
                value={ing.unit}
                onInput={(e) => {
                  ing.unit = e.currentTarget.value;
                }}
              />
              <input
                aria-label={ingredientLabel('name', i() + 1)}
                required
                maxlength="150"
                placeholder={t('Ingredient')}
                value={ing.name}
                onInput={(e) => {
                  ing.name = e.currentTarget.value;
                }}
              />
              <button
                type="button"
                class="icon-button"
                aria-label={ingredientLabel('remove', i() + 1)}
                disabled={form().ingredients.length === 1}
                onClick={() =>
                  field(
                    'ingredients',
                    form().ingredients.filter((_, n) => n !== i()),
                  )
                }
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          )}
        </For>
        <label>
          {t('Instructions')}
          <span class="muted">{t('— one step per line')}</span>
          <textarea
            required
            rows="5"
            placeholder={t(
              'Bring a big pot of water to a boil.\nGather everyone around the table.',
            )}
            value={steps()}
            onInput={(e) => setSteps(e.currentTarget.value)}
          />
        </label>
        <label>
          {t('Source link')}
          <span class="muted">{t('— optional')}</span>
          <input
            type="url"
            placeholder="https://…"
            value={form().source}
            onInput={(e) => field('source', e.currentTarget.value)}
          />
        </label>
        <ErrorBox error={error()} />
        <div class="modal-actions">
          <button type="button" class="button secondary" onClick={props.close}>
            {t('Cancel')}
          </button>
          <button class="button primary" disabled={busy()}>
            {busy() ? t('Saving…') : t('Save recipe')}
            <Icon name="check" size={17} />
          </button>
        </div>
      </form>
    </Modal>
  );
}
function RecipeDetail(props: {
  recipe: Recipe;
  close: () => void;
  edit: () => void;
}) {
  const [servings, setServings] = createSignal(props.recipe.servings);
  const [archiving, setArchiving] = createSignal(false);
  const [error, setError] = createSignal('');
  async function archive() {
    setArchiving(true);
    try {
      await api(`/recipes/${props.recipe.id}`, {
        method: 'PATCH',
        body: { version: props.recipe.version, archived: true },
      });
      await refreshRecipes();
      props.close();
      toast(t('Recipe archived. Existing meal plans keep it.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setArchiving(false);
    }
  }
  return (
    <Modal title={props.recipe.title} close={props.close} wide>
      <Art recipe={props.recipe} large />
      <p class="detail-description">{props.recipe.description}</p>
      <div class="detail-meta">
        <span>
          <Icon name="clock" />
          {props.recipe.minutes} {t('minutes')}
        </span>
        <label>
          {t('Servings')}
          <input
            aria-label={t('Adjust servings')}
            type="number"
            min="1"
            max="100"
            value={servings()}
            onInput={(e) => {
              const n = e.currentTarget.valueAsNumber;
              if (n >= 1 && n <= 100) setServings(n);
            }}
          />
        </label>
      </div>
      <div class="detail-columns">
        <section>
          <h3>{t('What you’ll need')}</h3>
          <ul class="ingredients">
            <For each={props.recipe.ingredients}>
              {(ing) => (
                <li>
                  <label>
                    <input type="checkbox" />
                    <span>
                      <strong>
                        {scaledQuantity(
                          ing.quantity,
                          servings(),
                          props.recipe.servings,
                        )}{' '}
                        {ing.unit}
                      </strong>{' '}
                      {ing.name}
                    </span>
                  </label>
                </li>
              )}
            </For>
          </ul>
        </section>
        <section>
          <h3>{t('Let’s make it')}</h3>
          <ol class="steps">
            <For each={props.recipe.steps}>{(step) => <li>{step}</li>}</For>
          </ol>
        </section>
      </div>
      <Show when={props.recipe.source}>
        <a
          class="source-link"
          target="_blank"
          rel="noopener noreferrer"
          href={props.recipe.source}
        >
          {t('Original recipe ↗')}
        </a>
      </Show>
      <ErrorBox error={error()} />
      <div class="modal-actions">
        <Show when={!props.recipe.archived}>
          <button
            class="text-button danger"
            disabled={archiving()}
            onClick={archive}
          >
            {t('Archive recipe')}
          </button>
          <button class="button secondary" onClick={props.edit}>
            <Icon name="edit" size={17} />
            {t('Edit recipe')}
          </button>
        </Show>
      </div>
    </Modal>
  );
}
function RecipesPage() {
  const [query, setQuery] = createSignal('');
  const [filter, setFilter] = createSignal<RecipeFilter>({ kind: 'all' });
  const [selected, setSelected] = createSignal<Recipe>();
  const [editing, setEditing] = createSignal<Recipe | 'new'>();
  const tags = () =>
    [...new Set((recipes() ?? []).flatMap((r) => r.tags))].sort();
  const filtered = () => filterRecipes(recipes() ?? [], query(), filter());
  return (
    <>
      <section class="page-heading">
        <div>
          <span class="eyebrow">{t('PASSED AROUND. MADE OUR OWN.')}</span>
          <h1>
            {t('Our recipe book')}
            <span class="accent-dot">.</span>
          </h1>
          <p>
            {t('The keepers, the comfort food, the “can we have that again?”')}
          </p>
        </div>
        <button class="button primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} />
          {t('Add a recipe')}
        </button>
      </section>
      <section class="library-toolbar">
        <label class="search-field">
          <Icon name="search" />
          <input
            aria-label={t('Search recipes')}
            placeholder={t('Find something delicious…')}
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </label>
        <span class="recipe-count">
          {recipeCountLabel(recipes()?.length ?? 0)}
        </span>
      </section>
      <div class="filter-row">
        <button
          classList={{ active: filter().kind === 'all' }}
          onClick={() => setFilter({ kind: 'all' })}
        >
          {t('All recipes')}
        </button>
        <button
          classList={{ active: filter().kind === 'favorites' }}
          onClick={() => setFilter({ kind: 'favorites' })}
        >
          <Icon name="heart" size={15} />
          {t('Favorites')}
        </button>
        <For each={tags()}>
          {(tag) => (
            <button
              classList={{
                active: filter().kind === 'tag' && filter().tag === tag,
              }}
              onClick={() => setFilter({ kind: 'tag', tag })}
            >
              {tag}
            </button>
          )}
        </For>
      </div>
      <ErrorBox error={recipesError()} retry={() => refreshRecipes()} />
      <Show when={recipes.loading}>
        <div class="empty">{t('Opening the recipe book…')}</div>
      </Show>
      <div class="recipe-grid">
        <For each={filtered()}>
          {(r) => <RecipeCard recipe={r} open={() => setSelected(r)} />}
        </For>
        <Show when={!recipes.loading && !recipesError()}>
          <button class="add-recipe-card" onClick={() => setEditing('new')}>
            <span>
              <Icon name="plus" size={25} />
            </span>
            <h3>{t('Make room for a new favorite')}</h3>
            <p>
              {t('A family classic or something new.')}
              <br />
              {t('Every recipe has a place here.')}
            </p>
            <b>{t('Add a recipe ↗')}</b>
          </button>
        </Show>
      </div>
      <Show
        when={
          !filtered().length && (recipes()?.length ?? 0) > 0 && !recipes.loading
        }
      >
        <p class="empty">
          {t('No recipes match just yet. Try another search or tag.')}
        </p>
      </Show>
      <aside class="notebook-note">
        <span>✳</span>
        <p>
          {t('Some recipes are written down.')}
          <br />
          <strong>{t('The best ones are passed around.')}</strong>
        </p>
        <span class="handwritten">{t('a little taste of home')}</span>
      </aside>
      <Show when={selected()} keyed>
        {(r) => (
          <RecipeDetail
            recipe={r}
            close={() => setSelected()}
            edit={() => {
              setSelected();
              setEditing(r);
            }}
          />
        )}
      </Show>
      <Show when={editing()} keyed>
        {(r) => (
          <RecipeEditor
            recipe={r === 'new' ? undefined : r}
            close={() => setEditing()}
            saved={() => setEditing()}
          />
        )}
      </Show>
    </>
  );
}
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
render(
  () => (
    <Router root={Shell}>
      <Route path="/" component={WeekPage} />
      <Route path="/recipes" component={RecipesPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="*" component={NotFound} />
    </Router>
  ),
  document.getElementById('root')!,
);
