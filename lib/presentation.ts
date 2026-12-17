import type { RhymeGender, RhymeMatch, RhymeMode } from "./rhyme-engine";

export const RHYME_MODES: readonly RhymeMode[] = [
  "rimes",
  "assonances",
  "alliterations",
];

export const RHYME_GENDERS: readonly RhymeGender[] = [
  "feminine",
  "masculine",
];

export const RHYME_MODE_LABELS: Record<RhymeMode, string> = {
  rimes: "Rimes",
  assonances: "Assonances",
  alliterations: "Allitérations",
};

export const RHYME_GENDER_LABELS: Record<RhymeGender, string> = {
  feminine: "Féminin",
  masculine: "Masculin",
};

export const RHYME_MODE_HINTS: Record<RhymeMode, string> = {
  rimes: "Sons finaux identiques, de la dernière voyelle accentuée à la fin du mot",
  assonances: "Au moins une voyelle du mot cible, dans le même ordre",
  alliterations: "Au moins une consonne du mot cible, dans le même ordre",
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

export interface RhymeMatchGroup {
  match: RhymeMatch;
  matches: RhymeMatch[];
  count: number;
  otherWords: string[];
}

function compareGroupRepresentatives(a: RhymeMatch, b: RhymeMatch): number {
  if (a.word.length !== b.word.length) return a.word.length - b.word.length;
  if (a.frequency !== b.frequency) return b.frequency - a.frequency;
  if (a.word !== b.word) return a.word < b.word ? -1 : 1;
  if (a.phon !== b.phon) return a.phon < b.phon ? -1 : 1;
  return a.syllables - b.syllables;
}

export function groupRhymeMatches(
  matches: readonly RhymeMatch[],
): RhymeMatchGroup[] {
  const groups = new Map<string, RhymeMatch[]>();
  for (const match of matches) {
    const existing = groups.get(match.phon);
    if (existing) {
      existing.push(match);
    } else {
      groups.set(match.phon, [match]);
    }
  }

  return Array.from(groups.values(), (variants) => {
    let representative = variants[0];
    for (const candidate of variants.slice(1)) {
      if (compareGroupRepresentatives(candidate, representative) < 0) {
        representative = candidate;
      }
    }
    return {
      match: representative,
      matches: variants,
      count: variants.length,
      otherWords: variants
        .filter((variant) => variant !== representative)
        .map((variant) => variant.word),
    };
  });
}

export function buildSearchUrl({
  query,
  mode,
  syllables = null,
  gender = null,
  classical = false,
  page = 1,
}: {
  query: string;
  mode: RhymeMode;
  syllables?: number | null;
  gender?: RhymeGender | null;
  classical?: boolean;
  page?: number;
}): string {
  const params = new URLSearchParams();
  const trimmedQuery = query.trim();
  if (trimmedQuery) params.set("mot", trimmedQuery);
  if (mode !== "rimes") params.set("mode", mode);
  if (mode === "rimes" && syllables !== null) {
    params.set("syllabes", String(syllables));
  }
  if (gender !== null) {
    params.set("genre", gender === "feminine" ? "feminin" : "masculin");
  }
  if (mode === "rimes" && classical) params.set("classique", "1");
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/?${search}` : "/";
}
