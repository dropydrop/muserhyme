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

interface TargetPronunciation {
  phon: string;
  phonemes: string[];
  lastVowel: string | null;
  phonTail: string | null;
  firstPhoneme: string | null;
}

interface CandidatePhonInfo {
  phonemes: string[];
  lastVowel: string | null;
  phonTail: string | null;
  firstPhoneme: string | null;
}

interface CandidateMatch {
  entry: DictionaryEntry;
  matched: string;
  suffixLength: number | null;
  tier: number;
  richness: number;
  isTargetDerivative: boolean;
  familyKey: string;
  occurrence: number;
  adjustedRichness: number;
  effectiveFrequency: number;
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

function commonPhonemeSuffixLength(a: string, b: string): number {
  return Array.from(longestCommonSuffix(a, b)).length;
}

function commonPhonemePrefixLength(a: readonly string[], b: readonly string[]): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) {
    length += 1;
  }
  return length;
}

function getPhonInfo(phon: string): CandidatePhonInfo {
  const phonemes = tokenizePhonemes(phon);
  let lastVowelIndex = -1;
  for (let index = phonemes.length - 1; index >= 0; index--) {
    if (getPhonemeClass(phonemes[index]) === "vowel") {
      lastVowelIndex = index;
      break;
    }
  }
  const first = phonemes[0];
  const firstPhoneme =
    first !== undefined && getPhonemeClass(first) !== undefined ? first : null;
  return {
    phonemes,
    lastVowel: lastVowelIndex >= 0 ? phonemes[lastVowelIndex] : null,
    phonTail: lastVowelIndex >= 0 ? phonemes.slice(lastVowelIndex).join("") : null,
    firstPhoneme,
  };
}

export function getLastVowelPhoneme(phon: string): string | null {
  return getPhonInfo(phon).lastVowel;
}

export function getInitialPhoneme(phon: string): string | null {
  return getPhonInfo(phon).firstPhoneme;
}

export function getInitialConsonant(phon: string): string | null {
  const first = getInitialPhoneme(phon);
  return first !== null && getPhonemeClass(first) === "consonant" ? first : null;
}

export function getFamilyKey(frequency: number): string {
  return String(frequency);
}

function compareTieBreakers(a: CandidateMatch, b: CandidateMatch): number {
  const wordComparison = compareStrings(a.entry.word, b.entry.word);
  if (wordComparison !== 0) return wordComparison;
  const phonComparison = compareStrings(a.entry.phon, b.entry.phon);
  if (phonComparison !== 0) return phonComparison;
  return a.entry.syllables - b.entry.syllables;
}

const TARGET_DERIVATIVE_RICHNESS_CAP = 2;

function compareByTier(a: CandidateMatch, b: CandidateMatch): number {
  return b.tier - a.tier;
}

function compareCandidates(
  a: CandidateMatch,
  b: CandidateMatch,
  useAdjustedValues: boolean,
): number {
  const tierComparison = compareByTier(a, b);
  if (tierComparison !== 0) return tierComparison;
  if (useAdjustedValues) {
    if (a.adjustedRichness !== b.adjustedRichness) {
      return b.adjustedRichness - a.adjustedRichness;
    }
    if (a.isTargetDerivative !== b.isTargetDerivative) {
      return a.isTargetDerivative ? 1 : -1;
    }
    if (a.effectiveFrequency !== b.effectiveFrequency) {
      return b.effectiveFrequency - a.effectiveFrequency;
    }
  } else {
    if (a.isTargetDerivative !== b.isTargetDerivative) {
      return a.isTargetDerivative ? 1 : -1;
    }
    if (a.richness !== b.richness) return b.richness - a.richness;
    if (a.entry.frequency !== b.entry.frequency) {
      return b.entry.frequency - a.entry.frequency;
    }
  }
  return compareTieBreakers(a, b);
}

function orderCandidates(candidates: CandidateMatch[]): CandidateMatch[] {
  const baseOrder = [...candidates].sort((a, b) => compareCandidates(a, b, false));
  const seenWords = new Set<string>();
  const uniqueCandidates: CandidateMatch[] = [];
  for (const candidate of baseOrder) {
    if (seenWords.has(candidate.entry.word)) continue;
    seenWords.add(candidate.entry.word);
    uniqueCandidates.push(candidate);
  }

  const familyOccurrences = new Map<string, number>();
  for (const candidate of uniqueCandidates) {
    const groupKey = `${candidate.tier}|${
      candidate.isTargetDerivative ? "derivative" : "direct"
    }|${candidate.familyKey}`;
    const occurrence = familyOccurrences.get(groupKey) ?? 0;
    familyOccurrences.set(groupKey, occurrence + 1);
    candidate.occurrence = occurrence;
    const familyRichness = Math.max(0, candidate.richness - occurrence);
    candidate.adjustedRichness = candidate.isTargetDerivative
      ? Math.min(familyRichness, TARGET_DERIVATIVE_RICHNESS_CAP)
      : familyRichness;
    candidate.effectiveFrequency = candidate.entry.frequency / (occurrence + 1);
  }

  return uniqueCandidates.sort((a, b) => compareCandidates(a, b, true));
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

  const targetPronunciations: TargetPronunciation[] = [];
  for (const entry of entries) {
    if (entry.word !== normalizedQuery) continue;
    const info = getPhonInfo(entry.phon);
    targetPronunciations.push({
      phon: entry.phon,
      phonemes: info.phonemes,
      lastVowel: info.lastVowel,
      phonTail: info.phonTail,
      firstPhoneme: info.firstPhoneme,
    });
  }

  let targetKeys: Set<string> | null = null;
  if (options.mode !== "lettres") {
    if (targetPronunciations.length === 0) {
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
    for (const target of targetPronunciations) {
      const key =
        options.mode === "assonances" ? target.lastVowel : target.firstPhoneme;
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

  const queryLength = Array.from(normalizedQuery).length;
  const candidates: CandidateMatch[] = [];
  for (const entry of entries) {
    if (entry.word === normalizedQuery) continue;
    if (syllableFilter !== null && entry.syllables !== syllableFilter) continue;

    const isTargetDerivative =
      queryLength >= 3 && entry.word.startsWith(normalizedQuery);
    const familyKey = getFamilyKey(entry.frequency);

    if (options.mode === "lettres") {
      const suffix = longestCommonSuffix(entry.word, normalizedQuery);
      if (suffix.length === 0) continue;
      let phoneticRichness = 0;
      for (const target of targetPronunciations) {
        phoneticRichness = Math.max(
          phoneticRichness,
          commonPhonemeSuffixLength(entry.phon, target.phon),
        );
      }
      const suffixLength = Array.from(suffix).length;
      candidates.push({
        entry,
        matched: suffix,
        suffixLength,
        tier: suffixLength,
        richness: phoneticRichness,
        isTargetDerivative,
        familyKey,
        occurrence: 0,
        adjustedRichness: 0,
        effectiveFrequency: entry.frequency,
      });
    } else if (options.mode === "assonances") {
      const info = getPhonInfo(entry.phon);
      if (info.lastVowel === null || !targetKeys?.has(info.lastVowel)) continue;
      let exactTail = false;
      let phoneticRichness = 0;
      for (const target of targetPronunciations) {
        if (target.lastVowel !== info.lastVowel) continue;
        if (target.phonTail === info.phonTail) exactTail = true;
        phoneticRichness = Math.max(
          phoneticRichness,
          commonPhonemeSuffixLength(entry.phon, target.phon),
        );
      }
      candidates.push({
        entry,
        matched: info.lastVowel,
        suffixLength: null,
        tier: exactTail ? 1 : 0,
        richness: phoneticRichness,
        isTargetDerivative,
        familyKey,
        occurrence: 0,
        adjustedRichness: 0,
        effectiveFrequency: entry.frequency,
      });
    } else {
      const info = getPhonInfo(entry.phon);
      if (info.firstPhoneme === null || !targetKeys?.has(info.firstPhoneme)) continue;
      let prefixRichness = 0;
      for (const target of targetPronunciations) {
        if (target.firstPhoneme !== info.firstPhoneme) continue;
        prefixRichness = Math.max(
          prefixRichness,
          commonPhonemePrefixLength(info.phonemes, target.phonemes),
        );
      }
      candidates.push({
        entry,
        matched: info.firstPhoneme,
        suffixLength: null,
        tier: 0,
        richness: prefixRichness,
        isTargetDerivative,
        familyKey,
        occurrence: 0,
        adjustedRichness: 0,
        effectiveFrequency: entry.frequency,
      });
    }
  }

  const orderedCandidates = orderCandidates(candidates);
  const total = orderedCandidates.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const page = total === 0 ? 1 : Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;
  const results: RhymeMatch[] = orderedCandidates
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
