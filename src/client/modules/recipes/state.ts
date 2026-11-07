import {
  createEffect,
  createResource,
  createRoot,
  createSignal,
} from 'solid-js';
import { type Recipe } from '../../../shared/model';
import { api } from '../../lib/api';
import { session } from '../access/session';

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

export { recipes, recipesError, refreshRecipes };
