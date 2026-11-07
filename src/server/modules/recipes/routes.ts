import { Hono } from 'hono';
import { z } from 'zod';
import { t } from '../../../shared/i18n';
import { recipeSchema } from '../../../shared/model';
import type { Env } from '../../env';
import { body } from '../../http/body';
import { recipe } from '../recipes/mapper';
import {
  createRecipe,
  findRecipe,
  listRecipes,
  patchRecipe,
  updateRecipe,
} from './repository';
export const recipesRoutes = new Hono<Env>();
recipesRoutes.get('/api/recipes', async (c) => {
  const rows = await listRecipes(c.env.DB, c.get('household'));
  return c.json(rows.map(recipe));
});
recipesRoutes.get('/api/recipes/:id', async (c) => {
  const row = await findRecipe(c.env.DB, c.req.param('id'), c.get('household'));
  return row
    ? c.json(recipe(row))
    : c.json({ error: t('Recipe not found.') }, 404);
});
recipesRoutes.post('/api/recipes', async (c) => {
  const data = recipeSchema.parse(await body(c));
  const id = crypto.randomUUID();
  const row = await createRecipe(
    c.env.DB,
    id,
    c.get('household'),
    data.title,
    JSON.stringify(data),
  );
  return c.json(recipe(row!), 201);
});
recipesRoutes.put('/api/recipes/:id', async (c) => {
  const input = z
    .object({ version: z.number().int().positive(), recipe: recipeSchema })
    .parse(await body(c));
  const row = await updateRecipe(
    c.env.DB,
    input.recipe.title,
    JSON.stringify(input.recipe),
    c.req.param('id'),
    c.get('household'),
    input.version,
  );
  return row
    ? c.json(recipe(row))
    : c.json(
        {
          error: t(
            'This recipe changed or was archived. Reload before editing again.',
          ),
        },
        409,
      );
});
recipesRoutes.patch('/api/recipes/:id', async (c) => {
  const input = z
    .object({
      version: z.number().int().positive(),
      favorite: z.boolean().optional(),
      archived: z.boolean().optional(),
    })
    .refine((v) => v.favorite !== undefined || v.archived !== undefined)
    .parse(await body(c));
  const row = await patchRecipe(
    c.env.DB,
    input.favorite === undefined ? null : Number(input.favorite),
    input.archived === undefined ? null : Number(input.archived),
    input.archived === undefined ? null : Number(input.archived),
    c.req.param('id'),
    c.get('household'),
    input.version,
  );
  return row
    ? c.json(recipe(row))
    : c.json({ error: t('This recipe changed. Reload and try again.') }, 409);
});
