CREATE TABLE day_entries (
  id INTEGER PRIMARY KEY,
  entry_date TEXT NOT NULL UNIQUE,
  score INTEGER CHECK (score BETWEEN 1 AND 5),
  note TEXT NOT NULL DEFAULT '',
  is_special INTEGER NOT NULL DEFAULT 0 CHECK (is_special IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (score IS NOT NULL OR is_special = 1)
);

-- id = HMAC(token del cookie, password): né il token né la password sono qui.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE TABLE login_attempts (
  ip TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
