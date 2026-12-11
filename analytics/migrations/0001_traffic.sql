CREATE TABLE traffic (
  id INTEGER PRIMARY KEY,
  time INTEGER NOT NULL,
  event TEXT NOT NULL,
  path TEXT NOT NULL,
  exhibit TEXT,
  source TEXT NOT NULL,
  referrer TEXT,
  country TEXT,
  region TEXT,
  browser TEXT NOT NULL,
  device TEXT NOT NULL,
  ip TEXT
);

CREATE INDEX traffic_time ON traffic (time);
