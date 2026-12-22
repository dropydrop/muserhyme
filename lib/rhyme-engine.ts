import { findDictionaryEntries, getDictionaryLookup } from "./dictionary-lookup";
import { normalizeWord } from "./normalize";
import {
  analyzePhonemes,
  commonPrefixLength,
  longestCommonSubsequencePairs,
  type PhonemeAnalysis,
} from "./phonetics";
import type { DictionaryEntry } from "./types";

export type RhymeMode = "rimes" | "assonances" | "alliterations";

export const RHYME_PAGE_SIZE = 50;

export type RhymeSearchStatus =
  | "ok"
  | "empty_query"
  | "phonetics_unavailable"
  | "no_key";

export interface RhymeMatch extends DictionaryEntry {
  matched: string;
  rhymeSyllables: number | null;
  lemme?: string | null;
  cgram?: string | null;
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
  normalizedQuery: string;
  targetPhon: string | null;
  syllableFilter: number | null;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: RhymeMatch[];
}

interface TargetAnalysis extends PhonemeAnalysis {
  syllables: number;
}

interface CandidateMatch {
  entry: DictionaryEntry;
  matched: string;
  exact: number;
  richness: number;
  score: number | null;
  rhymeSyllables: number | null;
}

interface PairMatch {
  matched: string;
  richness: number;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function getLastVowelPhoneme(phon: string): string | null {
  return analyzePhonemes(phon).tonicVowel;
}

export function getRhymeKey(phon: string): string | null {
  return analyzePhonemes(phon).rhymeKey;
}

export function getVowelPhonemes(phon: string): string[] {
  return analyzePhonemes(phon).vowelPhonemes;
}

export function getConsonantPhonemes(phon: string): string[] {
  return analyzePhonemes(phon).consonantPhonemes;
}

export function getRhymeSyllables(phon: string): number | null {
  return analyzePhonemes(phon).rhymeSyllables;
}

function commonSubsequence(
  target: readonly string[],
  candidate: readonly string[],
): string[] {
  return longestCommonSubsequencePairs(target, candidate).map(
    ([targetIndex]) => target[targetIndex],
  );
}

function evaluatePair(
  mode: RhymeMode,
  target: PhonemeAnalysis,
  candidate: PhonemeAnalysis,
): PairMatch | null {
  if (mode === "rimes") {
    if (
      target.rhymeKey === null ||
      candidate.rhymeKey === null ||
      target.rhymeKey !== candidate.rhymeKey
    ) {
      return null;
    }
    return {
      matched: candidate.rhymeKey,
      richness:
        commonPrefixLength(target.rhymeBlock, candidate.rhymeBlock) +
        commonPrefixLength(target.support, candidate.support),
    };
  }

  if (mode === "assonances") {
    const sequence = commonSubsequence(
      target.vowelPhonemes,
      candidate.vowelPhonemes,
    );
    if (sequence.length === 0) return null;
    return {
      matched: sequence.join(""),
      richness: sequence.length,
    };
  }

  const sequence = commonSubsequence(
    target.consonantPhonemes,
    candidate.consonantPhonemes,
  );
  if (sequence.length === 0) return null;
  return {
    matched: sequence.join(""),
    richness: sequence.length,
  };
}

const RHYME_RICHNESS_WEIGHT = 0.4;
const RHYME_FREQUENCY_WEIGHT = 0.5;
const RHYME_SYLLABLE_BONUS = 0.8;

function getRhymeScore(
  richness: number,
  frequency: number,
  syllables: number,
  targetSyllables: number,
): number {
  const safeFrequency =
    Number.isFinite(frequency) && frequency > 0 ? frequency : 0;
  return (
    RHYME_RICHNESS_WEIGHT * richness +
    RHYME_FREQUENCY_WEIGHT * Math.log10(1 + safeFrequency) +
    (syllables === targetSyllables ? RHYME_SYLLABLE_BONUS : 0)
  );
}

function compareCandidates(a: CandidateMatch, b: CandidateMatch): number {
  if (a.exact !== b.exact) return b.exact - a.exact;
  if (a.score !== null && b.score !== null) {
    if (a.score !== b.score) return b.score - a.score;
  } else if (a.richness !== b.richness) {
    return b.richness - a.richness;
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
  normalizedQuery: string,
  syllableFilter: number | null,
  pageSize: number,
): RhymeSearchResult {
  return {
    status,
    mode: options.mode,
    normalizedQuery,
    targetPhon: null,
    syllableFilter,
    total: 0,
    page: 1,
    pageSize,
    totalPages: 0,
    results: [],
  };
}

function isTargetUsable(mode: RhymeMode, target: PhonemeAnalysis): boolean {
  if (mode === "rimes") return target.rhymeKey !== null;
  if (mode === "assonances") return target.vowelPhonemes.length > 0;
  return target.consonantPhonemes.length > 0;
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
    options.page !== undefined &&
    Number.isFinite(options.page) &&
    options.page >= 1
      ? Math.floor(options.page)
      : 1;
  const syllableFilter =
    options.mode === "rimes" &&
    options.syllables !== undefined &&
    options.syllables !== null &&
    Number.isInteger(options.syllables)
      ? options.syllables
      : null;
  if (normalizedQuery.length === 0) {
    return buildEmptyResult(
      options,
      "empty_query",
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const lookup = getDictionaryLookup(entries, getRhymeKey);
  const targetEntries = findDictionaryEntries(lookup, normalizedQuery) ?? [];
  const targetEntrySet = new Set(targetEntries);
  const targetAnalyses: TargetAnalysis[] = [];
  for (const entry of targetEntries) {
    targetAnalyses.push({
      ...analyzePhonemes(entry.phon),
      syllables: entry.syllables,
    });
  }

  if (targetAnalyses.length === 0) {
    return buildEmptyResult(
      options,
      "phonetics_unavailable",
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const usableTargets = targetAnalyses.filter((target) =>
    isTargetUsable(options.mode, target),
  );
  if (usableTargets.length === 0) {
    return buildEmptyResult(
      options,
      "no_key",
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const targetPhon = usableTargets[0].phon;
  const targetSyllables = usableTargets[0].syllables;
  const candidates: CandidateMatch[] = [];
  for (const entry of entries) {
    if (targetEntrySet.has(entry)) continue;

    const analysis = analyzePhonemes(entry.phon);
    if (
      options.mode === "rimes" &&
      syllableFilter !== null &&
      analysis.rhymeSyllables !== syllableFilter
    ) {
      continue;
    }

    let bestMatch: PairMatch | null = null;
    let bestExact = 0;
    for (const target of usableTargets) {
      const match = evaluatePair(options.mode, target, analysis);
      if (!match) continue;
      const exact =
        options.mode === "rimes" && entry.phon === target.phon ? 1 : 0;
      if (
        bestMatch === null ||
        exact > bestExact ||
        (exact === bestExact &&
          (match.richness > bestMatch.richness ||
            (match.richness === bestMatch.richness &&
              compareStrings(match.matched, bestMatch.matched) < 0)))
      ) {
        bestMatch = match;
        bestExact = exact;
      }
    }

    if (bestMatch === null) continue;

    candidates.push({
      entry,
      matched: bestMatch.matched,
      exact: bestExact,
      richness: bestMatch.richness,
      score:
        options.mode === "rimes"
          ? getRhymeScore(
              bestMatch.richness,
              entry.frequency,
              entry.syllables,
              targetSyllables,
            )
          : null,
      rhymeSyllables:
        options.mode === "rimes" ? analysis.rhymeSyllables : null,
    });
  }

  candidates.sort(compareCandidates);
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
      lemme: candidate.entry.lemme ?? null,
      cgram: candidate.entry.cgram ?? null,
      matched: candidate.matched,
      rhymeSyllables: candidate.rhymeSyllables,
    }));

  return {
    status: "ok",
    mode: options.mode,
    normalizedQuery,
    targetPhon,
    syllableFilter,
    total,
    page,
    pageSize,
    totalPages,
    results,
  };
}
