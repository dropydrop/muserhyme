import Link from "next/link";
import type { RhymeGender, RhymeMode } from "../lib/rhyme-engine";
import { buildSearchUrl } from "../lib/presentation";

type PageItem = number | "left-ellipsis" | "right-ellipsis";

function getPageItems(current: number, total: number): PageItem[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }
  let start = Math.max(2, current - 1);
  let end = Math.min(total - 1, current + 1);
  if (current <= 3) {
    start = 2;
    end = Math.min(total - 1, 4);
  }
  if (current >= total - 2) {
    start = Math.max(2, total - 3);
    end = total - 1;
  }
  const items: PageItem[] = [1];
  if (start > 2) items.push("left-ellipsis");
  for (let page = start; page <= end; page++) items.push(page);
  if (end < total - 1) items.push("right-ellipsis");
  items.push(total);
  return items;
}

interface PaginationProps {
  query: string;
  mode: RhymeMode;
  syllables: number | null;
  gender: RhymeGender | null;
  classical: boolean;
  page: number;
  totalPages: number;
}

export function Pagination({
  query,
  mode,
  syllables,
  gender,
  classical,
  page,
  totalPages,
}: PaginationProps) {
  const base = { query, mode, syllables, gender, classical };

  return (
    <nav
      aria-label="Pagination des résultats"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-4 py-4 dark:border-stone-800 sm:px-6"
    >
      <p className="text-sm text-stone-500 dark:text-stone-400">
        Page {page} sur {totalPages}
      </p>

      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link
            href={buildSearchUrl({ ...base, page: page - 1 })}
            className="inline-flex h-9 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 dark:focus-visible:ring-stone-500"
          >
            Précédent
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-9 items-center rounded-lg border border-stone-200 px-3 text-sm font-medium text-stone-300 dark:border-stone-800 dark:text-stone-600"
          >
            Précédent
          </span>
        )}

        <div className="hidden items-center gap-1 sm:flex">
          {getPageItems(page, totalPages).map((item) => {
            if (typeof item === "string") {
              return (
                <span
                  key={item}
                  aria-hidden="true"
                  className="px-2 text-sm text-stone-400 dark:text-stone-500"
                >
                  …
                </span>
              );
            }
            if (item === page) {
              return (
                <span
                  key={item}
                  aria-current="page"
                  className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg bg-stone-900 px-2 text-sm font-semibold text-white dark:bg-stone-100 dark:text-stone-900"
                >
                  {item}
                </span>
              );
            }
            return (
              <Link
                key={item}
                href={buildSearchUrl({ ...base, page: item })}
                aria-label={`Page ${item}`}
                className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-transparent px-2 text-sm font-medium text-stone-600 transition hover:border-stone-200 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:text-stone-300 dark:hover:border-stone-700 dark:hover:bg-stone-800 dark:focus-visible:ring-stone-500"
              >
                {item}
              </Link>
            );
          })}
        </div>

        {page < totalPages ? (
          <Link
            href={buildSearchUrl({ ...base, page: page + 1 })}
            className="inline-flex h-9 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 dark:focus-visible:ring-stone-500"
          >
            Suivant
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex h-9 items-center rounded-lg border border-stone-200 px-3 text-sm font-medium text-stone-300 dark:border-stone-800 dark:text-stone-600"
          >
            Suivant
          </span>
        )}
      </div>
    </nav>
  );
}
