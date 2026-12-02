import type { Book, BookStatus, FinishedBook, IsoDate } from "@/types";

/** In the order they're offered: what most books in the library are comes first. */
export const STATUSES: readonly { value: BookStatus; label: string }[] = [
  { value: "finished", label: "Finished" },
  { value: "reading", label: "Reading" },
  { value: "not-started", label: "Not started" },
];

export function isStatus(value: unknown): value is BookStatus {
  return STATUSES.some((s) => s.value === value);
}

export function statusLabel(status: BookStatus): string {
  return STATUSES.find((s) => s.value === status)!.label;
}

export function isFinished(book: Book): book is FinishedBook {
  return book.status === "finished" && book.finishedAt != null;
}

/** The finished books only, in the same order. */
export function finishedBooks(books: Book[]): FinishedBook[] {
  return books.filter(isFinished);
}

/**
 * The draft moved to another status, keeping its dates consistent: finishing sets the finish date to today,
 * starting sets the start date to today unless there is one, and "not started" clears both.
 */
export function withStatus<T extends Pick<Book, "status" | "startedAt" | "finishedAt">>(
  draft: T,
  status: BookStatus,
  today: IsoDate,
): T {
  switch (status) {
    case "finished":
      return { ...draft, status, finishedAt: draft.finishedAt ?? today };
    case "reading":
      return { ...draft, status, startedAt: draft.startedAt ?? today, finishedAt: null };
    case "not-started":
      return { ...draft, status, startedAt: null, finishedAt: null };
  }
}
