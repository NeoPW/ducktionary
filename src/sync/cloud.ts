/**
 * Everything that talks to the backup server (see server/). Its address comes from EXPO_PUBLIC_BACKUP_URL; without
 * it (e.g. a fork) the whole feature is hidden. The address is public — the access code protects the data, and the
 * server scopes every request to the user it belongs to.
 */
import { getSession, setSession } from "@/sync/session";
import { SnapshotError, validateSnapshot, type Snapshot } from "@/sync/snapshot";
import { toError } from "@/utils/errors";

export type BackupInfo = { id: number; createdAt: string; bookCount: number; appVersion: string };

/** How many backups the server keeps per user (same number in server/src/backups.ts). */
export const KEPT_BACKUPS = 30;

/** Generous, because a library with many own cover photos is a few MB. */
const TIMEOUT_MS = 60_000;

const baseUrl = process.env.EXPO_PUBLIC_BACKUP_URL?.trim().replace(/\/+$/, "");

/** False when this build has no backup server — hide everything account-related. */
export const cloudConfigured = !!baseUrl;

/** A failed request with a message that can be shown to the user as-is. */
class CloudError extends Error {}

function errorFor(status: number): CloudError {
  if (status === 401) return new CloudError("Your access code isn't valid any more. Sign out, then sign in with a new one.");
  if (status === 404) return new CloudError("That backup doesn't exist any more.");
  if (status === 413) return new CloudError("Your library is too large for a cloud backup. Export a backup file instead.");
  return new CloudError(`The backup server had a problem (${status}). Try again later.`);
}

/** Sends one request; `body` makes it a POST. Resolves only for successful answers. */
async function request<T>(path: string, options: { code?: string; body?: string } = {}): Promise<T> {
  if (!baseUrl) throw new CloudError("Backups aren't set up in this version.");
  const code = options.code ?? (await getSession())?.code;
  if (!code) throw new CloudError("Sign in to use cloud backups.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(baseUrl + path, {
      method: options.body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${code}`, "Content-Type": "application/json" },
      body: options.body,
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401 && options.code) throw new CloudError("That access code isn't right.");
      throw errorFor(response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof CloudError) throw error;
    throw new CloudError("Couldn't reach the backup server. Check your connection.");
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Account ────────────────────────────────────────────────────────────────

export async function signIn(accessCode: string): Promise<void> {
  const code = accessCode.trim();
  // Anything else can't be a code, and can't be sent as a header either.
  if (!/^[\w-]+$/.test(code)) throw new CloudError("That access code isn't right.");
  const { name } = await request<{ name: string }>("/api/me", { code });
  await setSession({ name, code });
}

export async function signOut(): Promise<void> {
  await setSession(null);
}

// ─── Backups ────────────────────────────────────────────────────────────────

/** The signed-in user's cloud backups, newest first. */
export async function listCloudBackups(limit = KEPT_BACKUPS): Promise<BackupInfo[]> {
  return request<BackupInfo[]>(`/api/backups?limit=${limit}`);
}

export async function newestCloudBackup(): Promise<BackupInfo | null> {
  const [newest] = await listCloudBackups(1);
  return newest ?? null;
}

export async function uploadBackup(snapshot: Snapshot): Promise<void> {
  const query = `appVersion=${encodeURIComponent(snapshot.appVersion)}&bookCount=${snapshot.books.length}`;
  await request(`/api/backups?${query}`, { body: JSON.stringify(snapshot) });
}

/** Downloads one backup and checks it — the server stores whatever a client sent. */
export async function downloadBackup(id: number): Promise<Snapshot> {
  return validateSnapshot(await request<unknown>(`/api/backups/${id}`));
}

/** Turns errors into sentences a person can act on. */
export function friendlyError(error: unknown): string {
  if (error instanceof SnapshotError || error instanceof CloudError) return error.message;
  return toError(error).message || "Something went wrong.";
}
