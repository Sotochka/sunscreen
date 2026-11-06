import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { configureAccess, type Env } from './access';
import { t, validationMessage } from '../shared/i18n';
import { z, ZodError } from 'zod';
import {
  dateSchema,
  menuSchema,
  recipeSchema,
  type Recipe,
} from '../shared/model';

const app = new Hono<Env>();
const stamp = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
type Row = {
  id: string;
  data: string;
  favorite: number;
  archived_at: string | null;
  version: number;
};
const recipe = (r: Row): Recipe => ({
  ...JSON.parse(r.data),
  id: r.id,
  favorite: !!r.favorite,
  archived: !!r.archived_at,
  version: r.version,
});

app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  // No cross-origin mutation, including browser form submissions.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    const url = new URL(c.req.url);
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    const allowed =
      origin === url.origin ||
      (c.env.DEV_AUTH === 'true' &&
        local &&
        ['http://127.0.0.1:5173', 'http://localhost:5173'].includes(
          origin ?? '',
        ));
    if (origin && !allowed)
      return c.json({ error: t('This request came from another site.') }, 403);
    if (c.req.header('sec-fetch-site') === 'cross-site')
      return c.json({ error: t('Cross-site requests are not allowed.') }, 403);
    if (!c.req.header('content-type')?.includes('application/json'))
      return c.json({ error: t('Send JSON data.') }, 415);
    if (Number(c.req.header('content-length')) > 65536)
      return c.json({ error: t('This request is too large.') }, 413);
  }
  await next();
});
app.use(
  '/api/*',
  bodyLimit({
    maxSize: 65536,
    onError: (c) => c.json({ error: t('This request is too large.') }, 413),
  }),
);
configureAccess(app);
async function body(c: { req: { text: () => Promise<string> } }) {
  const raw = await c.req.text();
  if (new TextEncoder().encode(raw).length > 65536)
    throw new Error('BODY_TOO_LARGE');
  return JSON.parse(raw);
}
app.get('/api/recipes', async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT * FROM recipes WHERE household_id = ? AND archived_at IS NULL ORDER BY title COLLATE NOCASE LIMIT 1000',
  )
    .bind(c.get('household'))
    .all<Row>();
  return c.json(rows.results.map(recipe));
});
app.get('/api/recipes/:id', async (c) => {
  const row = await c.env.DB.prepare(
    'SELECT * FROM recipes WHERE id = ? AND household_id = ?',
  )
    .bind(c.req.param('id'), c.get('household'))
    .first<Row>();
  return row
    ? c.json(recipe(row))
    : c.json({ error: t('Recipe not found.') }, 404);
});
app.post('/api/recipes', async (c) => {
  const data = recipeSchema.parse(await body(c));
  const id = crypto.randomUUID();
  const row = await c.env.DB.prepare(
    'INSERT INTO recipes (id, household_id, title, data) VALUES (?, ?, ?, ?) RETURNING *',
  )
    .bind(id, c.get('household'), data.title, JSON.stringify(data))
    .first<Row>();
  return c.json(recipe(row!), 201);
});
app.put('/api/recipes/:id', async (c) => {
  const input = z
    .object({ version: z.number().int().positive(), recipe: recipeSchema })
    .parse(await body(c));
  const row = await c.env.DB.prepare(
    `UPDATE recipes SET title = ?, data = ?, version = version + 1, updated_at = ${stamp} WHERE id = ? AND household_id = ? AND version = ? AND archived_at IS NULL RETURNING *`,
  )
    .bind(
      input.recipe.title,
      JSON.stringify(input.recipe),
      c.req.param('id'),
      c.get('household'),
      input.version,
    )
    .first<Row>();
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
app.patch('/api/recipes/:id', async (c) => {
  const input = z
    .object({
      version: z.number().int().positive(),
      favorite: z.boolean().optional(),
      archived: z.boolean().optional(),
    })
    .refine((v) => v.favorite !== undefined || v.archived !== undefined)
    .parse(await body(c));
  const row = await c.env.DB.prepare(
    `UPDATE recipes SET favorite = COALESCE(?, favorite), archived_at = CASE WHEN ? = 1 THEN ${stamp} WHEN ? = 0 THEN NULL ELSE archived_at END, version = version + 1, updated_at = ${stamp} WHERE id = ? AND household_id = ? AND version = ? RETURNING *`,
  )
    .bind(
      input.favorite === undefined ? null : Number(input.favorite),
      input.archived === undefined ? null : Number(input.archived),
      input.archived === undefined ? null : Number(input.archived),
      c.req.param('id'),
      c.get('household'),
      input.version,
    )
    .first<Row>();
  return row
    ? c.json(recipe(row))
    : c.json({ error: t('This recipe changed. Reload and try again.') }, 409);
});
app.get('/api/menu', async (c) => {
  const start = dateSchema.parse(c.req.query('start'));
  const end = dateSchema.parse(c.req.query('end'));
  if (end < start || (Date.parse(end) - Date.parse(start)) / 86400000 > 31)
    return c.json({ error: t('Choose a range of up to 31 days.') }, 400);
  const rows = await c.env.DB.prepare(
    'SELECT m.*, r.data AS recipe_data, r.favorite, r.archived_at, r.version AS recipe_version FROM menu_entries m LEFT JOIN recipes r ON m.recipe_id = r.id AND m.household_id = r.household_id WHERE m.household_id = ? AND m.date >= ? AND m.date <= ? ORDER BY m.date, m.id',
  )
    .bind(c.get('household'), start, end)
    .all<Record<string, unknown>>();
  return c.json(
    rows.results.map((r) => ({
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
app.post('/api/menu', async (c) => {
  const data = menuSchema.parse(await body(c));
  if (data.recipeId) {
    const found = await c.env.DB.prepare(
      'SELECT id FROM recipes WHERE id = ? AND household_id = ? AND archived_at IS NULL',
    )
      .bind(data.recipeId, c.get('household'))
      .first();
    if (!found) return c.json({ error: t('Choose an available recipe.') }, 400);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO menu_entries (id, household_id, date, meal, recipe_id, text, servings) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      id,
      c.get('household'),
      data.date,
      data.meal,
      data.recipeId,
      data.text,
      data.servings,
    )
    .run();
  return c.json({ id }, 201);
});
app.patch('/api/menu/:id', async (c) => {
  const data = z
    .object({
      version: z.number().int().positive(),
      date: dateSchema,
      meal: z.enum(['breakfast', 'lunch', 'dinner']),
      servings: z.number().min(0.25).max(100),
    })
    .parse(await body(c));
  const row = await c.env.DB.prepare(
    'UPDATE menu_entries SET date = ?, meal = ?, servings = ?, version = version + 1 WHERE id = ? AND household_id = ? AND version = ? RETURNING id',
  )
    .bind(
      data.date,
      data.meal,
      data.servings,
      c.req.param('id'),
      c.get('household'),
      data.version,
    )
    .first();
  return row
    ? c.json(row)
    : c.json({ error: t('This meal changed. Reload and try again.') }, 409);
});
app.delete('/api/menu/:id', async (c) => {
  const { version } = z
    .object({ version: z.number().int().positive() })
    .parse(await body(c));
  const row = await c.env.DB.prepare(
    'DELETE FROM menu_entries WHERE id = ? AND household_id = ? AND version = ? RETURNING id',
  )
    .bind(c.req.param('id'), c.get('household'), version)
    .first();
  return row
    ? c.json({ ok: true })
    : c.json({ error: t('This meal changed. Reload and try again.') }, 409);
});
app.post('/api/menu/copy', async (c) => {
  const { start } = z.object({ start: dateSchema }).parse(await body(c));
  // One atomic statement: copy only into an empty destination week. Never overwrite a plan.
  const result = await c.env.DB.prepare(
    `INSERT INTO menu_entries (id, household_id, date, meal, recipe_id, text, servings)
    SELECT lower(hex(randomblob(16))), household_id, date(date, '+7 days'), meal, recipe_id, text, servings FROM menu_entries
    WHERE household_id = ? AND date >= date(?, '-7 days') AND date < ?
    AND NOT EXISTS (SELECT 1 FROM menu_entries WHERE household_id = ? AND date >= ? AND date < date(?, '+7 days')) RETURNING id`,
  )
    .bind(c.get('household'), start, start, c.get('household'), start, start)
    .all();
  return result.results.length
    ? c.json({ count: result.results.length })
    : c.json(
        {
          error: t(
            'The previous week is empty, or this week already has meals. Copying needs an empty destination week.',
          ),
        },
        409,
      );
});
app.get('/api/export', async (c) => {
  const [recipes, menu] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM recipes WHERE household_id = ?')
      .bind(c.get('household'))
      .all(),
    c.env.DB.prepare('SELECT * FROM menu_entries WHERE household_id = ?')
      .bind(c.get('household'))
      .all(),
  ]);
  c.header('Content-Disposition', 'attachment; filename="family-table.json"');
  return c.json({
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    household: 'family',
    recipes: recipes.results,
    menu: menu.results,
  });
});
app.all('/api', (c) => c.json({ error: t('API route not found.') }, 404));
app.all('/api/*', (c) => c.json({ error: t('API route not found.') }, 404));
app.onError((err, c) => {
  if (err instanceof ZodError)
    return c.json(
      {
        error: validationMessage(err),
      },
      400,
    );
  if (err instanceof SyntaxError)
    return c.json({ error: t('Invalid JSON data.') }, 400);
  if (err.message === 'BODY_TOO_LARGE')
    return c.json({ error: t('This request is too large.') }, 413);
  console.error('Request failed', c.req.method, c.req.path);
  return c.json(
    {
      error: t(
        'Something went wrong saving your family table. Please try again.',
      ),
    },
    500,
  );
});
export default app;
