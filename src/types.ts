/** Dates are stored as local ISO dates: `YYYY-MM-DD`. */
export type IsoDate = string;

export type Book = {
  id: number;
  isbn: string | null;
  title: string;
  authors: string[];
  pages: number | null;
  coverUrl: string | null;
  status: BookStatus;
  /** Only "reading" and "finished" books have a start date (optional). */
  startedAt: IsoDate | null;
  /** Set exactly when the book is finished. */
  finishedAt: IsoDate | null;
  /** ¼–5 in quarter-star steps, or null when unrated. */
  rating: number | null;
  comment: string | null;
  categories: string[];
  /** Whole cents (EUR). Only meaningful for bought books. */
  priceCents: number | null;
  format: BookFormat | null;
  acquisition: Acquisition | null;
  /** The series the book belongs to, and its number in it (null when unknown). */
  series: BookSeries | null;
  createdAt: string;
};

/** A finished book — the only kind the stats count. */
export type FinishedBook = Book & { status: "finished"; finishedAt: IsoDate };

export type BookStatus = "finished" | "reading" | "not-started";

export type BookSeries = { name: string; position: number | null };

export type BookFormat = "hardcover" | "paperback" | "ebook";
export type Acquisition = "bought" | "gift" | "borrowed";

/** A book before it is saved — from Open Library, a scan, or manual entry. */
export type BookDraft = Omit<Book, "id" | "createdAt">;
