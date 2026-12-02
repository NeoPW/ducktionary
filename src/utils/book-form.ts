import { coverUrlForIsbn } from "@/api/open-library";
import type { Acquisition, BookDraft, BookFormat, BookStatus, IsoDate } from "@/types";
import { formatPrice, isPriced, parsePrice } from "@/utils/book-attributes";
import { normalizeIsbn } from "@/utils/isbn";

/** Editable form state: text inputs stay strings until validation. */
export type BookFormState = {
  title: string;
  authors: string[];
  isbn: string;
  pages: string;
  coverUrl: string | null;
  status: BookStatus;
  /** Kept while switching status in the form, so switching back restores them; saved only where they belong. */
  startedAt: IsoDate | null;
  finishedAt: IsoDate | null;
  rating: number | null;
  comment: string;
  categories: string[];
  /** As typed, e.g. "12,99". */
  price: string;
  format: BookFormat | null;
  acquisition: Acquisition | null;
  /** Series name and its number, both as typed. */
  series: string;
  seriesPosition: string;
};

export type BookFormErrors = Partial<
  Record<"title" | "isbn" | "pages" | "startedAt" | "finishedAt" | "price" | "seriesPosition", string>
>;

export function draftToForm(draft: BookDraft): BookFormState {
  return {
    title: draft.title,
    authors: draft.authors,
    isbn: draft.isbn ?? "",
    pages: draft.pages != null ? String(draft.pages) : "",
    coverUrl: draft.coverUrl,
    status: draft.status,
    startedAt: draft.startedAt,
    finishedAt: draft.finishedAt,
    rating: draft.rating,
    comment: draft.comment ?? "",
    categories: draft.categories,
    // Shown without the currency sign; the field carries its own "€".
    price: draft.priceCents != null ? formatPrice(draft.priceCents).replace(/[^\d.,]/g, "") : "",
    format: draft.format,
    acquisition: draft.acquisition,
    series: draft.series?.name ?? "",
    seriesPosition: draft.series?.position != null ? String(draft.series.position).replace(".", ",") : "",
  };
}

/** Validates the form; returns either errors or a draft ready to save. */
export function formToDraft(
  form: BookFormState,
  today: IsoDate,
): { ok: true; draft: BookDraft } | { ok: false; errors: BookFormErrors } {
  const errors: BookFormErrors = {};

  const title = form.title.trim();
  if (!title) errors.title = "Every book needs a title.";

  const isbnText = form.isbn.trim();
  const isbn = isbnText ? normalizeIsbn(isbnText) : null;
  if (isbnText && !isbn) errors.isbn = "That doesn't look like a valid ISBN.";

  const pagesText = form.pages.trim();
  const pages = pagesText ? Number(pagesText) : null;
  if (pages != null && (!/^\d+$/.test(pagesText) || pages < 1 || pages > 20000)) {
    errors.pages = "Pages should be a whole number.";
  }

  // Dates only count where the status has them: no finish date unless finished, no start date unless started.
  const finished = form.status === "finished";
  const finishedAt = finished ? form.finishedAt : null;
  const startedAt = form.status === "not-started" ? null : form.startedAt;
  if (finished && !finishedAt) errors.finishedAt = "When did you finish it?";
  else if (finishedAt && finishedAt > today) errors.finishedAt = "That's in the future — no time-travelling geese.";

  // Only bought books carry a price; for gifts and loans the field is hidden and ignored.
  const priceCents = isPriced(form.acquisition) ? parsePrice(form.price) : null;
  if (priceCents != null && (Number.isNaN(priceCents) || priceCents > 100_000_00)) {
    errors.price = "Use a price like 12,99.";
  }

  // The number in the series: optional, positive, whole or with a decimal ("2,5" for a novella in between).
  const seriesName = form.series.trim();
  const positionText = form.seriesPosition.trim().replace(",", ".");
  const seriesPosition = positionText ? Number(positionText) : null;
  if (seriesPosition != null && (!/^\d+(\.\d+)?$/.test(positionText) || seriesPosition <= 0 || seriesPosition > 999)) {
    errors.seriesPosition = "Use a number like 2.";
  }

  if (startedAt && startedAt > today) {
    errors.startedAt = "That's in the future.";
  } else if (startedAt && finishedAt && startedAt > finishedAt) {
    errors.startedAt = "Started after you finished?";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    draft: {
      title,
      authors: form.authors,
      isbn,
      pages,
      coverUrl: form.coverUrl ?? (isbn ? coverUrlForIsbn(isbn) : null),
      status: form.status,
      startedAt,
      finishedAt,
      rating: form.rating,
      comment: form.comment.trim() || null,
      categories: form.categories,
      priceCents,
      format: form.format,
      acquisition: form.acquisition,
      series: seriesName ? { name: seriesName, position: seriesPosition } : null,
    },
  };
}
