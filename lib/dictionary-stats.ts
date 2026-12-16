import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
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
    const phonemes = tokenizePhonemes(entry.phon);
    let lastVowelIndex = -1;
    for (let index = 0; index < phonemes.length; index++) {
      const symbol = phonemes[index];
      const phonemeClass = getPhonemeClass(symbol);
      if (phonemeClass === "vowel") {
        vowels.add(symbol);
        lastVowelIndex = index;
      } else if (phonemeClass === "consonant") {
        consonants.add(symbol);
      }
    }
    if (lastVowelIndex !== -1) {
      endings.add(phonemes.slice(lastVowelIndex).join(""));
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
