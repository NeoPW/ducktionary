/** Who is signed in to the backup server: a name and their access code, kept in the phone's secure storage. */
import * as SecureStore from "expo-secure-store";

export type Session = { name: string; code: string };
type Listener = (session: Session | null) => void;

const KEY = "backup.session";
const listeners = new Set<Listener>();
let current: Session | null = null;
let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  try {
    const saved: unknown = JSON.parse((await SecureStore.getItemAsync(KEY)) ?? "null");
    const { name, code } = (saved ?? {}) as Partial<Session>;
    if (typeof name === "string" && typeof code === "string") current = { name, code };
  } catch {
    // Unreadable (e.g. restored from another phone): signed out, and signing in again overwrites it.
  }
}

/** The saved session, read from storage once per app start. */
export async function getSession(): Promise<Session | null> {
  await (loading ??= load());
  return current;
}

export async function setSession(session: Session | null): Promise<void> {
  await getSession(); // so a slow first read can't overwrite this
  if (session) await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  else await SecureStore.deleteItemAsync(KEY);
  current = session;
  for (const listener of listeners) listener(session);
}

/** Calls `listener` with the current session now and whenever it changes; returns an unsubscribe. */
export function subscribeToSession(listener: Listener): () => void {
  listeners.add(listener);
  getSession().then((session) => {
    if (listeners.has(listener)) listener(session);
  });
  return () => listeners.delete(listener);
}
