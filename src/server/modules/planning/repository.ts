import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { database } from '../../database/client';
import {
  members,
  planningEvents,
  planningGoals,
  timestamp,
} from '../../database/schema';
import {
  periodEnd,
  type EventInput,
  type Exceptions,
  type GoalInput,
  type PlanningEvent,
  type Goal,
} from '../../../shared/planning/model';
const event = (row: typeof planningEvents.$inferSelect): PlanningEvent => ({
  ...row.data,
  id: row.id,
  version: row.version,
  exceptions: row.exceptions,
});
const goal = (row: typeof planningGoals.$inferSelect): Goal => ({
  ...row.data,
  id: row.id,
  version: row.version,
});
export async function listEvents(db: D1Database, household: string) {
  const rows = await database(db)
    .select()
    .from(planningEvents)
    .where(eq(planningEvents.household_id, household))
    .limit(501)
    .all();
  return rows.map(event);
}
export async function getEvent(db: D1Database, household: string, id: string) {
  const row = await database(db)
    .select()
    .from(planningEvents)
    .where(
      and(
        eq(planningEvents.household_id, household),
        eq(planningEvents.id, id),
      ),
    )
    .get();
  return row ? event(row) : undefined;
}
export async function saveEvent(
  db: D1Database,
  household: string,
  data: EventInput,
  existing?: { id: string; version: number; exceptions: Exceptions },
) {
  const orm = database(db);
  const row = existing
    ? await orm
        .update(planningEvents)
        .set({
          data,
          exceptions: existing.exceptions,
          version: sql`${planningEvents.version} + 1`,
          updated_at: timestamp,
        })
        .where(
          and(
            eq(planningEvents.id, existing.id),
            eq(planningEvents.household_id, household),
            eq(planningEvents.version, existing.version),
          ),
        )
        .returning()
        .get()
    : await orm
        .insert(planningEvents)
        .values({
          id: crypto.randomUUID(),
          household_id: household,
          data,
          exceptions: {},
        })
        .returning()
        .get();
  return row ? event(row) : undefined;
}
export async function removeEvent(
  db: D1Database,
  household: string,
  id: string,
  version: number,
) {
  return database(db)
    .delete(planningEvents)
    .where(
      and(
        eq(planningEvents.household_id, household),
        eq(planningEvents.id, id),
        eq(planningEvents.version, version),
      ),
    )
    .returning({ id: planningEvents.id })
    .get();
}
export async function listGoals(
  db: D1Database,
  household: string,
  start: string,
  end: string,
) {
  return (
    await database(db)
      .select()
      .from(planningGoals)
      .where(
        and(
          eq(planningGoals.household_id, household),
          lte(planningGoals.period_start, end),
          gte(planningGoals.period_end, start),
        ),
      )
      .limit(1001)
      .all()
  ).map(goal);
}
export async function getGoal(db: D1Database, household: string, id: string) {
  const row = await database(db)
    .select()
    .from(planningGoals)
    .where(
      and(eq(planningGoals.household_id, household), eq(planningGoals.id, id)),
    )
    .get();
  return row ? goal(row) : undefined;
}
export async function saveGoal(
  db: D1Database,
  household: string,
  data: GoalInput,
  existing?: { id: string; version: number },
) {
  const values = {
    data,
    period_start: data.periodStart,
    period_end: periodEnd(data),
  };
  const orm = database(db);
  const row = existing
    ? await orm
        .update(planningGoals)
        .set({
          ...values,
          version: sql`${planningGoals.version} + 1`,
          updated_at: timestamp,
        })
        .where(
          and(
            eq(planningGoals.id, existing.id),
            eq(planningGoals.household_id, household),
            eq(planningGoals.version, existing.version),
          ),
        )
        .returning()
        .get()
    : await orm
        .insert(planningGoals)
        .values({ ...values, id: crypto.randomUUID(), household_id: household })
        .returning()
        .get();
  return row ? goal(row) : undefined;
}
export async function removeGoal(
  db: D1Database,
  household: string,
  id: string,
  version: number,
) {
  return database(db)
    .delete(planningGoals)
    .where(
      and(
        eq(planningGoals.household_id, household),
        eq(planningGoals.id, id),
        eq(planningGoals.version, version),
      ),
    )
    .returning({ id: planningGoals.id })
    .get();
}
export function approvedMembers(db: D1Database, household: string) {
  return database(db)
    .select({ id: members.id, email: members.email })
    .from(members)
    .where(
      and(eq(members.household_id, household), eq(members.status, 'approved')),
    )
    .all();
}
