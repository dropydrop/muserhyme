import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import type { DictionaryEntry } from "./types";

export type RhymeMode = "lettres" | "assonances" | "alliterations";

export const RHYME_PAGE_SIZE = 50;

export type RhymeSearchStatus =
  | "ok"
  | "empty_query"
  | "phonetics_unavailable"
  | "no_key";

export interface RhymeMatch extends DictionaryEntry {
  matched: string;
  suffixLength: number | null;
}

export interface RhymeSearchOptions {
  mode: RhymeMode;
  syllables?: number | null;
  page?: number;
  pageSize?: number;
}

export interface RhymeSearchResult {
  status: RhymeSearchStatus;
  mode: RhymeMode;
  query: string;
  normalizedQuery: string;
  syllableFilter: number | null;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: RhymeMatch[];
}

interface CandidateMatch {
  entry: DictionaryEntry;
  matched: string;
  suffixLength: number | null;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function longestCommonSuffix(a: string, b: string): string {
  const aChars = Array.from(a);
  const bChars = Array.from(b);
  let length = 0;
  while (
    length < aChars.length &&
    length < bChars.length &&
    aChars[aChars.length - 1 - length] === bChars[bChars.length - 1 - length]
  ) {
    length += 1;
  }
  return aChars.slice(aChars.length - length).join("");
}

export function getLastVowelPhoneme(phon: string): string | null {
  const phonemes = tokenizePhonemes(phon);
  for (let index = phonemes.length - 1; index >= 0; index--) {
    const symbol = phonemes[index];
    if (getPhonemeClass(symbol) === "vowel") return symbol;
  }
  return null;
}

export function getInitialConsonant(phon: string): string | null {
  const phonemes = tokenizePhonemes(phon);
  if (phonemes.length === 0) return null;
  return getPhonemeClass(phonemes[0]) === "consonant" ? phonemes[0] : null;
}

function compareCandidates(
  mode: RhymeMode,
  a: CandidateMatch,
  b: CandidateMatch,
): number {
  if (mode === "lettres") {
    const lengthA = a.suffixLength ?? 0;
    const lengthB = b.suffixLength ?? 0;
    if (lengthA !== lengthB) return lengthB - lengthA;
  }
  if (a.entry.frequency !== b.entry.frequency) {
    return b.entry.frequency - a.entry.frequency;
  }
  const wordComparison = compareStrings(a.entry.word, b.entry.word);
  if (wordComparison !== 0) return wordComparison;
  const phonComparison = compareStrings(a.entry.phon, b.entry.phon);
  if (phonComparison !== 0) return phonComparison;
  return a.entry.syllables - b.entry.syllables;
}

function buildEmptyResult(
  options: RhymeSearchOptions,
  status: Exclude<RhymeSearchStatus, "ok">,
  query: string,
  normalizedQuery: string,
  syllableFilter: number | null,
  pageSize: number,
): RhymeSearchResult {
  return {
    status,
    mode: options.mode,
    query,
    normalizedQuery,
    syllableFilter,
    total: 0,
    page: 1,
    pageSize,
    totalPages: 0,
    results: [],
  };
}

export function searchRhymes(
  entries: readonly DictionaryEntry[],
  query: string,
  options: RhymeSearchOptions,
): RhymeSearchResult {
  const normalizedQuery = normalizeWord(query);
  const pageSize =
    options.pageSize !== undefined &&
    Number.isFinite(options.pageSize) &&
    options.pageSize >= 1
      ? Math.floor(options.pageSize)
      : RHYME_PAGE_SIZE;
  const requestedPage =
    options.page !== undefined && Number.isFinite(options.page) && options.page >= 1
      ? Math.floor(options.page)
      : 1;
  const syllableFilter =
    options.syllables !== undefined &&
    options.syllables !== null &&
    Number.isInteger(options.syllables)
      ? options.syllables
      : null;

  if (normalizedQuery.length === 0) {
    return buildEmptyResult(
      options,
      "empty_query",
      query,
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  let targetKeys: Set<string> | null = null;
  if (options.mode !== "lettres") {
    const targetEntries = entries.filter((entry) => entry.word === normalizedQuery);
    if (targetEntries.length === 0) {
      return buildEmptyResult(
        options,
        "phonetics_unavailable",
        query,
        normalizedQuery,
        syllableFilter,
        pageSize,
      );
    }
    const keys = new Set<string>();
    for (const entry of targetEntries) {
      const key =
        options.mode === "assonances"
          ? getLastVowelPhoneme(entry.phon)
          : getInitialConsonant(entry.phon);
      if (key !== null) keys.add(key);
    }
    if (keys.size === 0) {
      return buildEmptyResult(
        options,
        "no_key",
        query,
        normalizedQuery,
        syllableFilter,
        pageSize,
      );
    }
    targetKeys = keys;
  }

  const candidates: CandidateMatch[] = [];
  for (const entry of entries) {
    if (entry.word === normalizedQuery) continue;
    if (syllableFilter !== null && entry.syllables !== syllableFilter) continue;

    if (options.mode === "lettres") {
      const suffix = longestCommonSuffix(entry.word, normalizedQuery);
      if (suffix.length > 0) {
        candidates.push({
          entry,
          matched: suffix,
          suffixLength: Array.from(suffix).length,
        });
      }
    } else if (options.mode === "assonances") {
      const vowel = getLastVowelPhoneme(entry.phon);
      if (vowel !== null && targetKeys?.has(vowel)) {
        candidates.push({ entry, matched: vowel, suffixLength: null });
      }
    } else {
      const consonant = getInitialConsonant(entry.phon);
      if (consonant !== null && targetKeys?.has(consonant)) {
        candidates.push({ entry, matched: consonant, suffixLength: null });
      }
    }
  }

  candidates.sort((a, b) => compareCandidates(options.mode, a, b));

  const seenWords = new Set<string>();
  const uniqueCandidates: CandidateMatch[] = [];
  for (const candidate of candidates) {
    if (seenWords.has(candidate.entry.word)) continue;
    seenWords.add(candidate.entry.word);
    uniqueCandidates.push(candidate);
  }

  const total = uniqueCandidates.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const page = total === 0 ? 1 : Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const results: RhymeMatch[] = uniqueCandidates
    .slice(start, start + pageSize)
    .map((candidate) => ({
      word: candidate.entry.word,
      phon: candidate.entry.phon,
      syllables: candidate.entry.syllables,
      frequency: candidate.entry.frequency,
      matched: candidate.matched,
      suffixLength: candidate.suffixLength,
    }));

  return {
    status: "ok",
    mode: options.mode,
    query,
    normalizedQuery,
    syllableFilter,
    total,
    page,
    pageSize,
    totalPages,
    results,
  };
}
