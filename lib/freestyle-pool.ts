import { loadDictionary } from "./dictionary";
import {
  FREESTYLE_MAX_SYLLABLES,
  FREESTYLE_MAX_WORD_LENGTH,
  FREESTYLE_MIN_FREQUENCY,
  FREESTYLE_MIN_SYLLABLES,
  isFreestyleFunctionWord,
  type FreestyleWord,
} from "./freestyle";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";
import {
  deduplicateHomophones,
  excludeConjugatedForms,
  filterByFrequency,
} from "./word-pool";

export function buildFreestylePool(
  entries: readonly DictionaryEntry[],
): readonly FreestyleWord[] {
  const frequent = filterByFrequency(entries, FREESTYLE_MIN_FREQUENCY);
  const withoutConjugated = excludeConjugatedForms(frequent);
  const withoutHomophones = deduplicateHomophones(withoutConjugated);
  const pool: FreestyleWord[] = [];
  for (const entry of withoutHomophones) {
    if (
      entry.syllables < FREESTYLE_MIN_SYLLABLES ||
      entry.syllables > FREESTYLE_MAX_SYLLABLES
    ) {
      continue;
    }
    if (
      entry.word.length === 0 ||
      Array.from(entry.word).length > FREESTYLE_MAX_WORD_LENGTH
    ) {
      continue;
    }
    if (isFreestyleFunctionWord(entry.word)) continue;
    if (entry.phon.trim().length === 0) continue;
    const rhymeKey = getRhymeKey(entry.phon);
    if (!rhymeKey) continue;
    pool.push({ word: entry.word, phon: entry.phon, rhymeKey });
  }
  return pool;
}

let dictionaryPoolPromise: Promise<readonly FreestyleWord[]> | null = null;

function startDictionaryPool(): Promise<readonly FreestyleWord[]> {
  const promise = loadDictionary()
    .then(({ entries }) => buildFreestylePool(entries))
    .catch((error: unknown) => {
      dictionaryPoolPromise = null;
      throw error;
    });
  void promise.catch(() => undefined);
  return promise;
}

dictionaryPoolPromise = startDictionaryPool();

export function getFreestyleDictionaryPool(): Promise<readonly FreestyleWord[]> {
  if (!dictionaryPoolPromise) {
    dictionaryPoolPromise = startDictionaryPool();
  }
  return dictionaryPoolPromise;
}
