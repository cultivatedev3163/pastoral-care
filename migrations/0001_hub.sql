-- Tasks, events, files and meeting minutes for Cultivate Church Hub.
-- Pastoral care data is NOT here: it stays in Planning Center.
-- People are stored only as Planning Center person ids.

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  date TEXT NOT NULL,            -- YYYY-MM-DD, church time zone
  time TEXT,                     -- HH:MM, optional
  location TEXT,
  notes TEXT,
  notes_by TEXT,
  notes_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  details TEXT,
  due TEXT,                      -- YYYY-MM-DD
  status TEXT NOT NULL DEFAULT 'todo',  -- todo | doing | done
  shared INTEGER NOT NULL DEFAULT 0,
  event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
  minutes_item_id INTEGER,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX tasks_event ON tasks(event_id);

CREATE TABLE task_assignees (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL,
  PRIMARY KEY (task_id, person_id)
);
CREATE INDEX assignees_person ON task_assignees(person_id);

CREATE TABLE date_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL,
  old_date TEXT,
  new_date TEXT NOT NULL,
  reason TEXT,
  state TEXT NOT NULL DEFAULT 'pending', -- pending | approved | declined
  created_at TEXT NOT NULL,
  decided_at TEXT
);
CREATE INDEX requests_state ON date_requests(state);

CREATE TABLE assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,            -- link | file
  url TEXT,
  file_key TEXT,
  content_type TEXT,
  size INTEGER,
  added_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE minutes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL DEFAULT 'circleback',
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  started_at TEXT NOT NULL,
  duration_min INTEGER,
  notes TEXT,                    -- Markdown summary from Circleback
  attendees TEXT,                -- JSON [{name,email}]
  tags TEXT,                     -- JSON
  created_at TEXT NOT NULL,
  UNIQUE (source, source_id)
);

CREATE TABLE minutes_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  minutes_id INTEGER NOT NULL REFERENCES minutes(id) ON DELETE CASCADE,
  source_item_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  assignee_name TEXT,
  assignee_email TEXT,
  task_id INTEGER
);
CREATE INDEX items_minutes ON minutes_items(minutes_id);
