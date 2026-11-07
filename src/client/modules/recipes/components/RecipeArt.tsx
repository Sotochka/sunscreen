import { t } from '../../../../shared/i18n';
import { type Recipe } from '../../../../shared/model';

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

export { Art };
