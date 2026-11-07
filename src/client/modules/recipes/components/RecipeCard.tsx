import { For } from 'solid-js';
import {
  favoriteLabel,
  minuteLabel,
  servingsLabel,
  t,
} from '../../../../shared/i18n';
import { type Recipe } from '../../../../shared/model';

import { Icon } from '../../../components/ui/Icon';
import { favorite } from '../actions';
import { Art } from './RecipeArt';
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

export { RecipeCard };
