import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = join(__dirname, '..', 'data', 'skill-workbench.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS skills (
    id            TEXT PRIMARY KEY,
    name          TEXT,
    display_name  TEXT,
    description   TEXT,
    version       TEXT,
    author        TEXT,
    license       TEXT,
    source        TEXT DEFAULT 'local',
    installed     INTEGER DEFAULT 1,
    raw_path      TEXT,
    last_fetched_at TEXT,
    created_at    TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at    TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS skill_meta (
    skill_id    TEXT PRIMARY KEY,
    category    TEXT,
    notes       TEXT,
    user_tags   TEXT,
    starred     INTEGER DEFAULT 0,
    rating      INTEGER,
    custom_rank INTEGER,
    updated_at  TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(skill_id) REFERENCES skills(id)
  );

  CREATE TABLE IF NOT EXISTS categories (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT UNIQUE NOT NULL,
    sort_order INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS fetch_runs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    run_at     TEXT DEFAULT CURRENT_TIMESTAMP,
    source     TEXT,
    status     TEXT,
    found      INTEGER,
    added      INTEGER,
    updated    INTEGER,
    duration_ms INTEGER,
    error      TEXT
  );
`);
