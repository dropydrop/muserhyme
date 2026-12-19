import {
  FREESTYLE_MAX_SYLLABLES,
  FREESTYLE_MAX_WORD_LENGTH,
  FREESTYLE_MIN_SYLLABLES,
  isFreestyleFunctionWord,
} from "./freestyle";
import { normalizeWord } from "./normalize";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";
import {
  deduplicateHomophones,
  excludeConjugatedForms,
  filterByFrequency,
} from "./word-pool";

export {
  deduplicateHomophones,
  excludeConjugatedForms,
  isExcludedConjugatedForm,
} from "./word-pool";

export const BLITZ_MIN_FREQUENCY = 10;

export function filterByBlitzFrequency(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  return filterByFrequency(entries, BLITZ_MIN_FREQUENCY);
}

function hasBlitzTargetShape(entry: DictionaryEntry): boolean {
  if (
    entry.syllables < FREESTYLE_MIN_SYLLABLES ||
    entry.syllables > FREESTYLE_MAX_SYLLABLES
  ) {
    return false;
  }
  if (
    entry.word.length === 0 ||
    Array.from(entry.word).length > FREESTYLE_MAX_WORD_LENGTH
  ) {
    return false;
  }
  if (isFreestyleFunctionWord(entry.word)) return false;
  if (entry.phon.trim().length === 0) return false;
  return getRhymeKey(entry.phon) !== null;
}

export function buildBlitzPool(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  const frequent = filterByBlitzFrequency(entries);
  const withoutConjugated = excludeConjugatedForms(frequent);
  const withoutHomophones = deduplicateHomophones(withoutConjugated);
  return withoutHomophones.filter(hasBlitzTargetShape);
}

export function normalizePoolWord(word: string): string {
  return normalizeWord(word).replace(/[’‘]/g, "'");
}
