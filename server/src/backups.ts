/** The `backups` tables. Every function takes the signed-in user and only ever touches their rows. */
import { HttpError } from "./errors.ts";

/** How many backups are kept per user; the app shows the same number (KEPT_BACKUPS in src/sync/cloud.ts). */
const KEPT_BACKUPS = 30;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
/** UTF-16 units per chunk: at most 3 bytes each in UTF-8, so a chunk stays below D1's 2 MB per row. */
const CHUNK_LENGTH = 600_000;

export type BackupInfo = { id: number; createdAt: string; bookCount: number; appVersion: string };

/** Splits text into chunks, never between the two halves of a surrogate pair (an emoji would break). */
function split(text: string): string[] {
  const chunks: string[] = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + CHUNK_LENGTH, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

/** Newest first. */
export async function listBackups(db: D1Database, user: string, limit: number): Promise<BackupInfo[]> {
  const { results } = await db
    .prepare(
      `SELECT id, created_at AS createdAt, book_count AS bookCount, app_version AS appVersion
       FROM backups WHERE user = ? ORDER BY id DESC LIMIT ?`,
    )
    .bind(user, Math.min(limit, KEPT_BACKUPS))
    .all<BackupInfo>();
  return results;
}

/**
 * Stores a snapshot and drops all but the newest backups, in one transaction. The text is not parsed (the free
 * plan has 10 ms of CPU per request); the app checks every snapshot it downloads.
 */
export async function createBackup(
  db: D1Database,
  user: string,
  { appVersion, bookCount, data }: { appVersion: string; bookCount: number; data: string },
): Promise<void> {
  if (!data) throw new HttpError(400, "The backup is empty");
  const mine = "(SELECT max(id) FROM backups WHERE user = ?)";
  await db.batch([
    db
      .prepare("INSERT INTO backups (user, created_at, app_version, book_count) VALUES (?, ?, ?, ?)")
      .bind(user, new Date().toISOString(), appVersion, bookCount),
    ...split(data).map((chunk, n) =>
      db.prepare(`INSERT INTO backup_chunks (backup_id, n, data) VALUES (${mine}, ?, ?)`).bind(user, n, chunk),
    ),
    db
      .prepare(
        `DELETE FROM backups WHERE user = ?1
         AND id NOT IN (SELECT id FROM backups WHERE user = ?1 ORDER BY id DESC LIMIT ?2)`,
      )
      .bind(user, KEPT_BACKUPS),
  ]);
}

/** The snapshot's JSON text. Someone else's backup looks exactly like a missing one. */
export async function readBackup(db: D1Database, user: string, id: number): Promise<string> {
  const { results } = await db
    .prepare(
      `SELECT c.data FROM backup_chunks c JOIN backups b ON b.id = c.backup_id
       WHERE b.id = ? AND b.user = ? ORDER BY c.n`,
    )
    .bind(id, user)
    .all<{ data: string }>();
  if (results.length === 0) throw new HttpError(404, "Backup not found");
  return results.map((row) => row.data).join("");
}
