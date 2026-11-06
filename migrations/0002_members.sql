CREATE TABLE members (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'revoked')),
  version INTEGER NOT NULL DEFAULT 1,
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  decided_at TEXT,
  UNIQUE(household_id, issuer, subject)
);
CREATE INDEX members_household_status ON members(household_id, status, requested_at);
