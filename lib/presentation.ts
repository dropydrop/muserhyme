import { tokenizePhonemes } from "./phonetics";
import type { RhymeMatch, RhymeMode } from "./rhyme-engine";

export const RHYME_MODES: readonly RhymeMode[] = [
  "rimes",
  "assonances",
  "alliterations",
];

export const RHYME_MODE_LABELS: Record<RhymeMode, string> = {
  rimes: "Rimes",
  assonances: "Assonances",
  alliterations: "Allitérations",
};

export const RHYME_MODE_SHORT_HINTS: Record<RhymeMode, string> = {
  rimes: "Mêmes sons finaux",
  assonances: "Mêmes voyelles",
  alliterations: "Mêmes consonnes",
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

export function sortRhymeMatchesBySelection(
  matches: readonly RhymeMatch[],
  targetPhon: string,
  selectedIndices: Iterable<number>,
): RhymeMatch[] {
  const targetPhonemes = tokenizePhonemes(targetPhon);
  const selected = new Set<number>();
  for (const index of selectedIndices) {
    if (Number.isInteger(index) && index >= 0 && index < targetPhonemes.length) {
      selected.add(index);
    }
  }
  if (selected.size === 0) return [...matches];

  const selectedSymbolCounts = new Map<string, number>();
  for (const targetIndex of selected) {
    const symbol = targetPhonemes[targetIndex];
    selectedSymbolCounts.set(symbol, (selectedSymbolCounts.get(symbol) ?? 0) + 1);
  }

  const targetLength = targetPhonemes.length;
  return matches
    .map((match, order) => {
      const candidatePhonemes = tokenizePhonemes(match.phon);
      const candidateCounts = new Map<string, number>();
      for (const symbol of candidatePhonemes) {
        candidateCounts.set(symbol, (candidateCounts.get(symbol) ?? 0) + 1);
      }

      let present = 0;
      for (const [symbol, required] of selectedSymbolCounts) {
        present += Math.min(required, candidateCounts.get(symbol) ?? 0);
      }

      let correctPositions = 0;
      for (const targetIndex of selected) {
        const positionFromEnd = targetLength - targetIndex;
        if (
          candidatePhonemes.length >= positionFromEnd &&
          candidatePhonemes[candidatePhonemes.length - positionFromEnd] ===
            targetPhonemes[targetIndex]
        ) {
          correctPositions += 1;
        }
      }

      return {
        match,
        order,
        allPresent: present === selected.size ? 1 : 0,
        correctPositions,
        present,
      };
    })
    .sort(
      (a, b) =>
        b.allPresent - a.allPresent ||
        b.correctPositions - a.correctPositions ||
        b.present - a.present ||
        a.order - b.order,
    )
    .map((entry) => entry.match);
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
  if (mode !== "rimes") params.set("mode", mode);
  if (mode === "rimes" && syllables !== null) {
    params.set("syllabes", String(syllables));
  }
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/?${search}` : "/";
}
