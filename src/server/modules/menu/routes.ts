import { Hono } from 'hono';
import { z } from 'zod';
import { t } from '../../../shared/i18n';
import { dateSchema, menuSchema } from '../../../shared/model';
import type { Env } from '../../env';
import { body } from '../../http/body';
import { recipe } from '../recipes/mapper';
import {
  copyWeek,
  createMeal,
  deleteMeal,
  findAvailableRecipe,
  listMenu,
  updateMeal,
} from './repository';
export const menuRoutes = new Hono<Env>();
menuRoutes.get('/api/menu', async (c) => {
  const start = dateSchema.parse(c.req.query('start'));
  const end = dateSchema.parse(c.req.query('end'));
  if (end < start || (Date.parse(end) - Date.parse(start)) / 86400000 > 31)
    return c.json({ error: t('Choose a range of up to 31 days.') }, 400);
  const rows = await listMenu(c.env.DB, c.get('household'), start, end);
  return c.json(
    rows.map((r) => ({
      id: r.id,
      date: r.date,
      meal: r.meal,
      recipeId: r.recipe_id,
      text: r.text ?? '',
      servings: r.servings,
      version: r.version,
      recipe: r.recipe_data
        ? recipe({
            id: String(r.recipe_id),
            data: String(r.recipe_data),
            favorite: Number(r.favorite),
            archived_at: r.archived_at as string | null,
            version: Number(r.recipe_version),
          })
        : null,
    })),
  );
});
menuRoutes.post('/api/menu', async (c) => {
  const data = menuSchema.parse(await body(c));
  if (data.recipeId) {
    const found = await findAvailableRecipe(
      c.env.DB,
      data.recipeId,
      c.get('household'),
    );
    if (!found) return c.json({ error: t('Choose an available recipe.') }, 400);
  }
  const id = crypto.randomUUID();
  await createMeal(
    c.env.DB,
    id,
    c.get('household'),
    data.date,
    data.meal,
    data.recipeId,
    data.text,
    data.servings,
  );
  return c.json({ id }, 201);
});
menuRoutes.patch('/api/menu/:id', async (c) => {
  const data = z
    .object({
      version: z.number().int().positive(),
      date: dateSchema,
      meal: z.enum(['breakfast', 'lunch', 'dinner']),
      servings: z.number().min(0.25).max(100),
    })
    .parse(await body(c));
  const row = await updateMeal(
    c.env.DB,
    data.date,
    data.meal,
    data.servings,
    c.req.param('id'),
    c.get('household'),
    data.version,
  );
  return row
    ? c.json(row)
    : c.json({ error: t('This meal changed. Reload and try again.') }, 409);
});
menuRoutes.delete('/api/menu/:id', async (c) => {
  const { version } = z
    .object({ version: z.number().int().positive() })
    .parse(await body(c));
  const row = await deleteMeal(
    c.env.DB,
    c.req.param('id'),
    c.get('household'),
    version,
  );
  return row
    ? c.json({ ok: true })
    : c.json({ error: t('This meal changed. Reload and try again.') }, 409);
});
menuRoutes.post('/api/menu/copy', async (c) => {
  const { start } = z.object({ start: dateSchema }).parse(await body(c));
  // One atomic statement: copy only into an empty destination week. Never overwrite a plan.
  const result = await copyWeek(c.env.DB, c.get('household'), start);
  return result.length
    ? c.json({ count: result.length })
    : c.json(
        {
          error: t(
            'The previous week is empty, or this week already has meals. Copying needs an empty destination week.',
          ),
        },
        409,
      );
});
