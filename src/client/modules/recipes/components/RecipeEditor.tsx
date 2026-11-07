import { createSignal, For } from 'solid-js';
import {
  colorLabels,
  ingredientLabel,
  t,
  validationMessage,
} from '../../../../shared/i18n';
import {
  recipeSchema,
  type Recipe,
  type RecipeInput,
} from '../../../../shared/model';
import { api } from '../../../lib/api';
import { TagSelect } from './TagSelect';

import { ErrorBox } from '../../../components/ui/ErrorBox';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import { toast } from '../../../components/ui/notifications';
import { recipes, refreshRecipes } from '../state';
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

export { RecipeEditor };
