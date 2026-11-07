import { Hono } from 'hono';
import type { Env } from '../../env';
import { exportMenu, exportRecipes } from './repository';
export const exportRoutes = new Hono<Env>();
exportRoutes.get('/api/export', async (c) => {
  const [recipes, menu] = await Promise.all([
    exportRecipes(c.env.DB, c.get('household')),
    exportMenu(c.env.DB, c.get('household')),
  ]);
  c.header('Content-Disposition', 'attachment; filename="family-table.json"');
  return c.json({
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    household: 'family',
    recipes,
    menu,
  });
});
