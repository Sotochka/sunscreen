import { and, eq, getTableColumns, gte, isNull, lte, sql } from 'drizzle-orm';
import type { Meal } from '../../../shared/model';
import { database } from '../../database/client';
import { menuEntries, recipes } from '../../database/schema';

export function findAvailableRecipe(
  db: D1Database,
  recipeId: string,
  household: string,
) {
  return database(db)
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.id, recipeId),
        eq(recipes.household_id, household),
        isNull(recipes.archived_at),
      ),
    )
    .get();
}
export function createMeal(
  db: D1Database,
  id: string,
  household: string,
  date: string,
  meal: Meal,
  recipeId: string | null,
  text: string,
  servings: number,
) {
  return database(db)
    .insert(menuEntries)
    .values({
      id,
      household_id: household,
      date,
      meal,
      recipe_id: recipeId,
      text,
      servings,
    })
    .run();
}
export function updateMeal(
  db: D1Database,
  date: string,
  meal: Meal,
  servings: number,
  id: string,
  household: string,
  version: number,
) {
  return database(db)
    .update(menuEntries)
    .set({ date, meal, servings, version: sql`${menuEntries.version} + 1` })
    .where(
      and(
        eq(menuEntries.id, id),
        eq(menuEntries.household_id, household),
        eq(menuEntries.version, version),
      ),
    )
    .returning({ id: menuEntries.id })
    .get();
}
export function deleteMeal(
  db: D1Database,
  id: string,
  household: string,
  version: number,
) {
  return database(db)
    .delete(menuEntries)
    .where(
      and(
        eq(menuEntries.id, id),
        eq(menuEntries.household_id, household),
        eq(menuEntries.version, version),
      ),
    )
    .returning({ id: menuEntries.id })
    .get();
}
export function copyWeek(db: D1Database, household: string, start: string) {
  // A single INSERT/SELECT keeps the empty-destination check atomic in D1.
  return database(db).all<{ id: string }>(sql`
    INSERT INTO menu_entries (id, household_id, date, meal, recipe_id, text, servings)
    SELECT lower(hex(randomblob(16))), household_id, date(date, '+7 days'), meal, recipe_id, text, servings FROM menu_entries
    WHERE household_id = ${household} AND date >= date(${start}, '-7 days') AND date < ${start}
    AND NOT EXISTS (SELECT 1 FROM menu_entries WHERE household_id = ${household} AND date >= ${start} AND date < date(${start}, '+7 days')) RETURNING id
  `);
}
export function listMenu(
  db: D1Database,
  household: string,
  start: string,
  end: string,
) {
  return database(db)
    .select({
      ...getTableColumns(menuEntries),
      recipe_data: recipes.data,
      favorite: recipes.favorite,
      archived_at: recipes.archived_at,
      recipe_version: recipes.version,
    })
    .from(menuEntries)
    .leftJoin(
      recipes,
      and(
        eq(menuEntries.recipe_id, recipes.id),
        eq(menuEntries.household_id, recipes.household_id),
      ),
    )
    .where(
      and(
        eq(menuEntries.household_id, household),
        gte(menuEntries.date, start),
        lte(menuEntries.date, end),
      ),
    )
    .orderBy(menuEntries.date, menuEntries.id)
    .all();
}
