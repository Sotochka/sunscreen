import { and, eq, isNull, sql } from 'drizzle-orm';
import { database } from '../../database/client';
import { recipes, timestamp } from '../../database/schema';

export function listRecipes(db: D1Database, household: string) {
  return database(db)
    .select()
    .from(recipes)
    .where(
      and(eq(recipes.household_id, household), isNull(recipes.archived_at)),
    )
    .orderBy(sql`${recipes.title} COLLATE NOCASE`)
    .limit(1000)
    .all();
}
export function findRecipe(db: D1Database, id: string, household: string) {
  return database(db)
    .select()
    .from(recipes)
    .where(and(eq(recipes.id, id), eq(recipes.household_id, household)))
    .get();
}
export function createRecipe(
  db: D1Database,
  id: string,
  household: string,
  title: string,
  data: string,
) {
  return database(db)
    .insert(recipes)
    .values({ id, household_id: household, title, data })
    .returning()
    .get();
}
export function updateRecipe(
  db: D1Database,
  title: string,
  data: string,
  id: string,
  household: string,
  version: number,
) {
  return database(db)
    .update(recipes)
    .set({
      title,
      data,
      version: sql`${recipes.version} + 1`,
      updated_at: timestamp,
    })
    .where(
      and(
        eq(recipes.id, id),
        eq(recipes.household_id, household),
        eq(recipes.version, version),
        isNull(recipes.archived_at),
      ),
    )
    .returning()
    .get();
}
export function patchRecipe(
  db: D1Database,
  favorite: number | null,
  archive: number | null,
  restore: number | null,
  id: string,
  household: string,
  version: number,
) {
  return database(db)
    .update(recipes)
    .set({
      favorite: favorite ?? undefined,
      archived_at: archive === 1 ? timestamp : restore === 0 ? null : undefined,
      version: sql`${recipes.version} + 1`,
      updated_at: timestamp,
    })
    .where(
      and(
        eq(recipes.id, id),
        eq(recipes.household_id, household),
        eq(recipes.version, version),
      ),
    )
    .returning()
    .get();
}
