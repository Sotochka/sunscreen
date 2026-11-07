import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

// Keep database column names and numeric flags stable for the v1 JSON export.
export const timestamp = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
export const recipes = sqliteTable(
  'recipes',
  {
    id: text('id').primaryKey(),
    household_id: text('household_id').notNull(),
    title: text('title').notNull(),
    data: text('data').notNull(),
    favorite: integer('favorite').notNull().default(0),
    archived_at: text('archived_at'),
    version: integer('version').notNull().default(1),
    created_at: text('created_at').notNull().default(timestamp),
    updated_at: text('updated_at').notNull().default(timestamp),
  },
  (t) => [
    index('recipes_household').on(t.household_id, t.archived_at, t.title),
    check('recipes_data_json', sql`json_valid(${t.data})`),
    check('recipes_favorite', sql`${t.favorite} IN (0, 1)`),
  ],
);
export const menuEntries = sqliteTable(
  'menu_entries',
  {
    id: text('id').primaryKey(),
    household_id: text('household_id').notNull(),
    date: text('date').notNull(),
    meal: text('meal', { enum: ['breakfast', 'lunch', 'dinner'] }).notNull(),
    recipe_id: text('recipe_id').references(() => recipes.id),
    text: text('text'),
    servings: real('servings').notNull(),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    index('menu_household_date').on(t.household_id, t.date),
    check('menu_meal', sql`${t.meal} IN ('breakfast', 'lunch', 'dinner')`),
    check('menu_servings', sql`${t.servings} > 0`),
    check(
      'menu_content',
      sql`${t.recipe_id} IS NOT NULL OR length(trim(${t.text})) > 0`,
    ),
  ],
);
export const members = sqliteTable(
  'members',
  {
    id: text('id').primaryKey(),
    household_id: text('household_id').notNull(),
    issuer: text('issuer').notNull(),
    subject: text('subject').notNull(),
    email: text('email').notNull(),
    status: text('status', {
      enum: ['pending', 'approved', 'rejected', 'revoked'],
    })
      .notNull()
      .default('pending'),
    version: integer('version').notNull().default(1),
    requested_at: text('requested_at').notNull().default(timestamp),
    decided_at: text('decided_at'),
  },
  (t) => [
    unique('members_identity').on(t.household_id, t.issuer, t.subject),
    index('members_household_status').on(
      t.household_id,
      t.status,
      t.requested_at,
    ),
    check(
      'members_status',
      sql`${t.status} IN ('pending', 'approved', 'rejected', 'revoked')`,
    ),
  ],
);

export const planningEvents = sqliteTable(
  'planning_events',
  {
    id: text('id').primaryKey(),
    household_id: text('household_id').notNull(),
    data: text('data', { mode: 'json' })
      .$type<import('../../shared/planning/model').EventInput>()
      .notNull(),
    exceptions: text('exceptions', { mode: 'json' })
      .$type<import('../../shared/planning/model').Exceptions>()
      .notNull()
      .default({}),
    version: integer('version').notNull().default(1),
    created_at: text('created_at').notNull().default(timestamp),
    updated_at: text('updated_at').notNull().default(timestamp),
  },
  (t) => [
    index('planning_events_household').on(t.household_id),
    check(
      'planning_events_json',
      sql`json_valid(${t.data}) AND json_valid(${t.exceptions})`,
    ),
  ],
);
export const planningGoals = sqliteTable(
  'planning_goals',
  {
    id: text('id').primaryKey(),
    household_id: text('household_id').notNull(),
    data: text('data', { mode: 'json' })
      .$type<import('../../shared/planning/model').GoalInput>()
      .notNull(),
    period_start: text('period_start').notNull(),
    period_end: text('period_end').notNull(),
    version: integer('version').notNull().default(1),
    created_at: text('created_at').notNull().default(timestamp),
    updated_at: text('updated_at').notNull().default(timestamp),
  },
  (t) => [
    index('planning_goals_household_period').on(
      t.household_id,
      t.period_start,
      t.period_end,
    ),
    check('planning_goals_json', sql`json_valid(${t.data})`),
  ],
);
