-- One backup = one complete snapshot of a user's library. Backups never change after they are written.
CREATE TABLE backups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user        TEXT    NOT NULL,
  created_at  TEXT    NOT NULL,
  app_version TEXT    NOT NULL,
  book_count  INTEGER NOT NULL
);

CREATE INDEX backups_user_idx ON backups (user, id);

-- The snapshot's JSON text, split because D1 allows at most 2 MB per row.
CREATE TABLE backup_chunks (
  backup_id INTEGER NOT NULL REFERENCES backups (id) ON DELETE CASCADE,
  n         INTEGER NOT NULL,
  data      TEXT    NOT NULL,
  PRIMARY KEY (backup_id, n)
) WITHOUT ROWID;
