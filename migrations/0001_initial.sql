PRAGMA foreign_keys = ON;
CREATE TABLE recipes (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  title TEXT NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data)),
  favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0, 1)),
  archived_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX recipes_household ON recipes(household_id, archived_at, title);
CREATE TABLE menu_entries (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  date TEXT NOT NULL,
  meal TEXT NOT NULL CHECK(meal IN ('breakfast', 'lunch', 'dinner')),
  recipe_id TEXT REFERENCES recipes(id),
  text TEXT,
  servings REAL NOT NULL CHECK(servings > 0),
  version INTEGER NOT NULL DEFAULT 1,
  CHECK(recipe_id IS NOT NULL OR length(trim(text)) > 0)
);
CREATE INDEX menu_household_date ON menu_entries(household_id, date);
