const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || './data/chorewheel.db';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL UNIQUE,
  pin_hash     TEXT NOT NULL,
  push_token   TEXT,
  rotation_idx INTEGER NOT NULL,           -- initial position 0..3
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vacations (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start    TEXT NOT NULL,                  -- ISO date YYYY-MM-DD
  end      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weeks (
  id              TEXT PRIMARY KEY,        -- e.g. "2026-W17"
  start_date      TEXT NOT NULL,           -- the Friday at 08:00 ISO
  voting_deadline TEXT,                    -- Monday 23:59 ISO
  closed          INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assignments (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  week_id          TEXT NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task             TEXT NOT NULL,          -- 'Kitchen' | 'Bathroom' | 'Toilet' | 'Floors'
  status           TEXT NOT NULL DEFAULT 'pending', -- pending|done|excused|penalised|missed
  photo_url        TEXT,
  is_penalty_task  INTEGER NOT NULL DEFAULT 0,
  completed_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_assignments_week ON assignments(week_id);
CREATE INDEX IF NOT EXISTS idx_assignments_user ON assignments(user_id);

CREATE TABLE IF NOT EXISTS votes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  week_id     TEXT NOT NULL REFERENCES weeks(id) ON DELETE CASCADE,
  offender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  voter_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice      TEXT NOT NULL,               -- 'excuse' | 'penalise'
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(week_id, offender_id, voter_id)
);

-- Penalty queue: tasks owed by offender / relief credits owed to non-offender,
-- consumed on the next assignment run.
CREATE TABLE IF NOT EXISTS penalty_queue (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,                -- 'extra' (owe one extra task) | 'relief' (skip a task)
  source_week TEXT NOT NULL,
  consumed   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Phase 2: shopping list
CREATE TABLE IF NOT EXISTS shopping_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  note         TEXT,
  added_by     INTEGER NOT NULL REFERENCES users(id),
  status       TEXT NOT NULL DEFAULT 'open',  -- open|claimed|bought|archived
  claimed_by   INTEGER REFERENCES users(id),
  cost_cents   INTEGER,
  receipt_url  TEXT,
  bought_at    TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shopping_splits (
  item_id   INTEGER NOT NULL REFERENCES shopping_items(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  share_cents INTEGER NOT NULL,
  paid      INTEGER NOT NULL DEFAULT 0,
  paid_at   TEXT,
  PRIMARY KEY (item_id, user_id)
);

CREATE TABLE IF NOT EXISTS settlements (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user   INTEGER NOT NULL REFERENCES users(id),
  to_user     INTEGER NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  note        TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title     TEXT NOT NULL,
  body      TEXT NOT NULL,
  data      TEXT,                          -- JSON blob
  read      INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);
`);

module.exports = db;
