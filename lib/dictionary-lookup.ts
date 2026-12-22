import {
  foldLigatures,
  normalizeSearchWord,
  stripDiacritics,
} from "./normalize";
import type { DictionaryEntry } from "./types";

export type RhymeKeyResolver = (phon: string) => string | null;

export interface DictionaryLookup {
  exact: Map<string, DictionaryEntry>;
  exactEntries: Map<string, DictionaryEntry[]>;
  folded: Map<string, DictionaryEntry[]>;
  accentless: Map<string, DictionaryEntry[]>;
  rhymeKeyOf: RhymeKeyResolver;
}

export interface DictionaryLookupTables {
  exactEntries: Map<string, DictionaryEntry[]>;
  folded: Map<string, DictionaryEntry[]>;
  accentless: Map<string, DictionaryEntry[]>;
}

interface CachedLookup {
  rhymeKeyOf: RhymeKeyResolver;
  lookup: DictionaryLookup;
}

const LOOKUP_CACHE = new WeakMap<readonly DictionaryEntry[], CachedLookup>();

function addToEntryList(
  map: Map<string, DictionaryEntry[]>,
  key: string,
  entry: DictionaryEntry,
): void {
  const existing = map.get(key);
  if (existing) {
    existing.push(entry);
  } else {
    map.set(key, [entry]);
  }
}

export function chooseBestEntry(
  entries: readonly DictionaryEntry[],
): DictionaryEntry {
  let best = entries[0];
  for (const entry of entries.slice(1)) {
    if (
      entry.frequency > best.frequency ||
      (entry.frequency === best.frequency && entry.word < best.word) ||
      (entry.frequency === best.frequency &&
        entry.word === best.word &&
        entry.phon < best.phon)
    ) {
      best = entry;
    }
  }
  return best;
}

function resolveAccentlessEntries(
  lookup: DictionaryLookup,
  matches: readonly DictionaryEntry[],
  normalized: string,
): readonly DictionaryEntry[] | null {
  if (matches.length === 1) return matches;
  const keys = matches.map((entry) => lookup.rhymeKeyOf(entry.phon));
  const firstKey = keys[0];
  if (firstKey !== null && keys.every((key) => key === firstKey)) {
    return matches;
  }

  const finalCharacter = normalized[normalized.length - 1];
  if (!finalCharacter) return null;
  const exactEndingMatches = matches.filter((entry) =>
    normalizeSearchWord(entry.word).endsWith(finalCharacter),
  );
  if (exactEndingMatches.length === 0) return null;
  const endingKeys = exactEndingMatches.map((entry) =>
    lookup.rhymeKeyOf(entry.phon),
  );
  const firstEndingKey = endingKeys[0];
  if (
    firstEndingKey === null ||
    endingKeys.some((key) => key !== firstEndingKey)
  ) {
    return null;
  }
  return exactEndingMatches;
}

export function buildLookupTables(
  entries: readonly DictionaryEntry[],
  normalizeKey: (word: string) => string = normalizeSearchWord,
): DictionaryLookupTables {
  const exactEntries = new Map<string, DictionaryEntry[]>();
  const folded = new Map<string, DictionaryEntry[]>();
  const accentless = new Map<string, DictionaryEntry[]>();
  for (const entry of entries) {
    const normalized = normalizeKey(entry.word);
    addToEntryList(exactEntries, normalized, entry);
    const foldedWord = foldLigatures(normalized);
    addToEntryList(folded, foldedWord, entry);
    addToEntryList(accentless, stripDiacritics(foldedWord), entry);
  }
  return { exactEntries, folded, accentless };
}

export function getDictionaryLookup(
  entries: readonly DictionaryEntry[],
  rhymeKeyOf: RhymeKeyResolver,
): DictionaryLookup {
  const cached = LOOKUP_CACHE.get(entries);
  if (cached && cached.rhymeKeyOf === rhymeKeyOf) return cached.lookup;

  const { exactEntries, folded, accentless } = buildLookupTables(entries);
  const exact = new Map<string, DictionaryEntry>();
  for (const [normalized, entriesForKey] of exactEntries) {
    exact.set(normalized, entriesForKey[0]);
  }

  const lookup: DictionaryLookup = {
    exact,
    exactEntries,
    folded,
    accentless,
    rhymeKeyOf,
  };
  LOOKUP_CACHE.set(entries, { rhymeKeyOf, lookup });
  return lookup;
}

export function findDictionaryEntry(
  lookup: DictionaryLookup,
  word: string,
): DictionaryEntry | null {
  const normalized = normalizeSearchWord(word);
  const exact = lookup.exact.get(normalized);
  if (exact) return exact;

  const foldedKey = foldLigatures(normalized);
  const foldedMatches = lookup.folded.get(foldedKey);
  if (foldedMatches && foldedMatches.length > 0) {
    return chooseBestEntry(foldedMatches);
  }

  const withoutAccents = lookup.accentless.get(stripDiacritics(foldedKey));
  if (!withoutAccents || withoutAccents.length === 0) return null;
  const resolved = resolveAccentlessEntries(lookup, withoutAccents, normalized);
  return resolved ? chooseBestEntry(resolved) : null;
}

export function findDictionaryEntries(
  lookup: DictionaryLookup,
  word: string,
): readonly DictionaryEntry[] | null {
  const normalized = normalizeSearchWord(word);
  const exact = lookup.exactEntries.get(normalized);
  if (exact && exact.length > 0) return exact;

  const foldedKey = foldLigatures(normalized);
  const foldedMatches = lookup.folded.get(foldedKey);
  if (foldedMatches && foldedMatches.length > 0) return foldedMatches;

  const withoutAccents = lookup.accentless.get(stripDiacritics(foldedKey));
  if (!withoutAccents || withoutAccents.length === 0) return null;
  return resolveAccentlessEntries(lookup, withoutAccents, normalized);
}
