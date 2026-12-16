import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export interface DictionaryStats {
  words: number;
  endings: number;
  vowels: number;
  consonants: number;
}

export function computeDictionaryStats(entries: readonly DictionaryEntry[]): DictionaryStats {
  const words = new Set<string>();
  const endings = new Set<string>();
  const vowels = new Set<string>();
  const consonants = new Set<string>();

  for (const entry of entries) {
    words.add(entry.word);
    const key = getRhymeKey(entry.phon);
    if (key !== null) {
      endings.add(key);
    }
    const phonemes = tokenizePhonemes(entry.phon);
    for (const symbol of phonemes) {
      const phonemeClass = getPhonemeClass(symbol);
      if (phonemeClass === "vowel") {
        vowels.add(symbol);
      } else if (phonemeClass === "consonant") {
        consonants.add(symbol);
      }
    }
  }

  return {
    words: words.size,
    endings: endings.size,
    vowels: vowels.size,
    consonants: consonants.size,
  };
}

const statsCache = new WeakMap<readonly DictionaryEntry[], DictionaryStats>();

export function getDictionaryStats(entries: readonly DictionaryEntry[]): DictionaryStats {
  const cached = statsCache.get(entries);
  if (cached) return cached;
  const stats = computeDictionaryStats(entries);
  statsCache.set(entries, stats);
  return stats;
}
