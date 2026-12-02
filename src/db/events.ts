/**
 * Tells interested parts of the app that the library changed: the automatic backup (any change) and the
 * inactivity reminder (only changes the user made — a restore or sample data isn't reading activity).
 */
export type ChangeSource = "user" | "restore" | "sample";
type Listener = (source: ChangeSource) => void;

const listeners = new Set<Listener>();

export function onLibraryChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyLibraryChanged(source: ChangeSource = "user"): void {
  for (const listener of listeners) listener(source);
}
