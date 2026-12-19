import { normalizeWord } from "./normalize";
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

export interface RhymeMatchGroup {
  key: string;
  representative: RhymeMatch;
  matches: readonly RhymeMatch[];
  count: number;
}

export function groupRhymeMatches(
  matches: readonly RhymeMatch[],
): RhymeMatchGroup[] {
  const groups = new Map<string, RhymeMatch[]>();
  for (const match of matches) {
    const lemma =
      typeof match.lemme === "string" && match.lemme.trim().length > 0
        ? normalizeWord(match.lemme)
        : null;
    const key =
      lemma === null
        ? `word:${normalizeWord(match.word)}\u0000phon:${match.phon}`
        : `phon:${match.phon}\u0000lemme:${lemma}`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(match);
    } else {
      groups.set(key, [match]);
    }
  }
  return Array.from(groups.entries()).map(([key, groupMatches]) => ({
    key,
    representative: groupMatches[0],
    matches: groupMatches,
    count: groupMatches.length,
  }));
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
