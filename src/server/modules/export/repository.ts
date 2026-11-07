import { eq } from 'drizzle-orm';
import { database } from '../../database/client';
import {
  menuEntries,
  recipes,
  planningEvents,
  planningGoals,
  members,
} from '../../database/schema';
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

export async function exportPlanning(db: D1Database, household: string) {
  const orm = database(db);
  const [events, goals, assignees] = await Promise.all([
    orm
      .select()
      .from(planningEvents)
      .where(eq(planningEvents.household_id, household))
      .all(),
    orm
      .select()
      .from(planningGoals)
      .where(eq(planningGoals.household_id, household))
      .all(),
    orm
      .select({ id: members.id, email: members.email })
      .from(members)
      .where(eq(members.household_id, household))
      .all(),
  ]);
  const referenced = new Set<string>();
  events.forEach((e) => {
    if (e.data.assigneeId) referenced.add(e.data.assigneeId);
    Object.values(e.exceptions).forEach((v) => {
      if (v?.assigneeId) referenced.add(v.assigneeId);
    });
  });
  goals.forEach((g) => {
    if (g.data.assigneeId) referenced.add(g.data.assigneeId);
  });
  return {
    events,
    goals,
    assignees: assignees.filter((m) => referenced.has(m.id)),
  };
}
