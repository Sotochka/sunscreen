import { Hono } from 'hono';
import type { Env } from '../../env';
import { exportMenu, exportRecipes, exportPlanning } from './repository';
export const exportRoutes = new Hono<Env>();
exportRoutes.get('/api/export', async (c) => {
  const [recipes, menu, planning] = await Promise.all([
    exportRecipes(c.env.DB, c.get('household')),
    exportMenu(c.env.DB, c.get('household')),
    exportPlanning(c.env.DB, c.get('household')),
  ]);
  c.header('Content-Disposition', 'attachment; filename="family-table.json"');
  return c.json({
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    household: 'family',
    recipes,
    menu,
    planning,
  });
});
