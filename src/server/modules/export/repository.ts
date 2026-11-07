import { eq } from 'drizzle-orm';
import { database } from '../../database/client';
import { menuEntries, recipes } from '../../database/schema';
export function exportRecipes(db: D1Database, household: string) {
  return database(db)
    .select()
    .from(recipes)
    .where(eq(recipes.household_id, household))
    .all();
}
export function exportMenu(db: D1Database, household: string) {
  return database(db)
    .select()
    .from(menuEntries)
    .where(eq(menuEntries.household_id, household))
    .all();
}
