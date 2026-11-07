import { createSignal, For, Show } from 'solid-js';
import { t } from '../../../../shared/i18n';
import { scaledQuantity, type Recipe } from '../../../../shared/model';
import { api } from '../../../lib/api';

import { ErrorBox } from '../../../components/ui/ErrorBox';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import { toast } from '../../../components/ui/notifications';
import { refreshRecipes } from '../state';
import { Art } from './RecipeArt';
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

export { RecipeDetail };
