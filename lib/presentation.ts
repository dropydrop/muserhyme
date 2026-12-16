import type { RhymeMode } from "./rhyme-engine";

export const RHYME_MODES: readonly RhymeMode[] = [
  "lettres",
  "assonances",
  "alliterations",
];

export const RHYME_MODE_LABELS: Record<RhymeMode, string> = {
  lettres: "Lettres",
  assonances: "Assonances",
  alliterations: "Allitérations",
};

export const RHYME_MODE_HINTS: Record<RhymeMode, string> = {
  lettres: "Terminaisons écrites",
  assonances: "Dernière voyelle",
  alliterations: "Consonne initiale",
};

export const SYLLABLE_VALUES = [1, 2, 3, 4, 5] as const;

const numberFormatter = new Intl.NumberFormat("fr-FR");
const frequencyFormatter = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 2,
});

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatFrequency(value: number): string {
  return frequencyFormatter.format(value);
}

export function formatSyllables(count: number): string {
  return `${count} syllabe${count > 1 ? "s" : ""}`;
}

export function buildSearchUrl({
  query,
  mode,
  syllables = null,
  page = 1,
}: {
  query: string;
  mode: RhymeMode;
  syllables?: number | null;
  page?: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQuery = query.trim();
  if (trimmedQuery) params.set("mot", trimmedQuery);
  if (mode !== "lettres") params.set("mode", mode);
  if (syllables !== null) params.set("syllabes", String(syllables));
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/?${search}` : "/";
}
