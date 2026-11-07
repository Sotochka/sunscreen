import { createSignal, For, Show } from 'solid-js';
import { recipeCountLabel, t } from '../../shared/i18n';
import {
  filterRecipes,
  type Recipe,
  type RecipeFilter,
} from '../../shared/model';

import { ErrorBox } from '../components/ui/ErrorBox';
import { Icon } from '../components/ui/Icon';
import { RecipeCard } from '../modules/recipes/components/RecipeCard';
import { RecipeDetail } from '../modules/recipes/components/RecipeDetail';
import { RecipeEditor } from '../modules/recipes/components/RecipeEditor';
import {
  recipes,
  recipesError,
  refreshRecipes,
} from '../modules/recipes/state';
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

export { RecipesPage };
