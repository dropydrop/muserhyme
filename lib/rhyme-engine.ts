import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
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

interface PhonAnalysis {
  phon: string;
  phonemes: string[];
  tonicIndex: number | null;
  tonicVowel: string | null;
  rhymeBlock: string[];
  rhymeKey: string | null;
  assonanceKey: string | null;
  rhymeSyllables: number | null;
  initialConsonant: string | null;
}

interface CandidateMatch {
  entry: DictionaryEntry;
  matched: string;
  exact: number;
  richness: number;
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

function isVowel(symbol: string): boolean {
  return getPhonemeClass(symbol) === "vowel";
}

function isConsonant(symbol: string): boolean {
  return getPhonemeClass(symbol) === "consonant";
}

function analyzePhone(phon: string): PhonAnalysis {
  const phonemes = tokenizePhonemes(phon);
  let tonicIndex: number | null = null;
  for (let index = phonemes.length - 1; index >= 0; index -= 1) {
    if (isVowel(phonemes[index]) && phonemes[index] !== "°") {
      tonicIndex = index;
      break;
    }
  }

  const finalSchwa = phonemes.length > 0 && phonemes[phonemes.length - 1] === "°";
  let rhymeBlock: string[] = [];
  let rhymeKey: string | null = null;
  let assonanceKey: string | null = null;
  let rhymeSyllables: number | null = null;
  let tonicVowel: string | null = null;

  if (tonicIndex !== null) {
    tonicVowel = phonemes[tonicIndex];
    rhymeBlock = phonemes.slice(tonicIndex);
    rhymeKey = rhymeBlock.join("");
    assonanceKey = tonicVowel;
    rhymeSyllables = rhymeBlock.filter(isVowel).length;
  } else if (finalSchwa) {
    rhymeBlock = ["°"];
    rhymeKey = "°";
    rhymeSyllables = 1;
  }

  const first = phonemes[0];
  const initialConsonant =
    first !== undefined && isConsonant(first) ? first : null;

  return {
    phon,
    phonemes,
    tonicIndex,
    tonicVowel,
    rhymeBlock,
    rhymeKey,
    assonanceKey,
    rhymeSyllables,
    initialConsonant,
  };
}

export function getLastVowelPhoneme(phon: string): string | null {
  return analyzePhone(phon).tonicVowel;
}

export function getRhymeKey(phon: string): string | null {
  return analyzePhone(phon).rhymeKey;
}

export function getAssonanceKey(phon: string): string | null {
  return analyzePhone(phon).assonanceKey;
}

export function getRhymeSyllables(phon: string): number | null {
  return analyzePhone(phon).rhymeSyllables;
}

export function getInitialConsonant(phon: string): string | null {
  return analyzePhone(phon).initialConsonant;
}

function commonPrefixLength(a: readonly string[], b: readonly string[]): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) {
    length += 1;
  }
  return length;
}

function getSupportLength(
  target: PhonAnalysis,
  candidate: PhonAnalysis,
): number {
  if (target.tonicIndex === null || candidate.tonicIndex === null) return 0;
  let targetIndex = target.tonicIndex - 1;
  let candidateIndex = candidate.tonicIndex - 1;
  let length = 0;
  while (targetIndex >= 0 && candidateIndex >= 0) {
    const targetSymbol = target.phonemes[targetIndex];
    const candidateSymbol = candidate.phonemes[candidateIndex];
    if (!isConsonant(targetSymbol) || !isConsonant(candidateSymbol)) break;
    if (targetSymbol !== candidateSymbol) break;
    length += 1;
    targetIndex -= 1;
    candidateIndex -= 1;
  }
  return length;
}

function getConsonantAttackPrefixLength(
  target: PhonAnalysis,
  candidate: PhonAnalysis,
): number {
  let length = 0;
  while (
    length < target.phonemes.length &&
    length < candidate.phonemes.length &&
    isConsonant(target.phonemes[length]) &&
    isConsonant(candidate.phonemes[length]) &&
    target.phonemes[length] === candidate.phonemes[length]
  ) {
    length += 1;
  }
  return length;
}

function evaluatePair(
  mode: RhymeMode,
  target: PhonAnalysis,
  candidate: PhonAnalysis,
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
        getSupportLength(target, candidate),
    };
  }

  if (mode === "assonances") {
    if (
      target.assonanceKey === null ||
      candidate.assonanceKey === null ||
      target.assonanceKey !== candidate.assonanceKey
    ) {
      return null;
    }
    return {
      matched: candidate.assonanceKey,
      richness:
        commonPrefixLength(target.rhymeBlock, candidate.rhymeBlock) +
        getSupportLength(target, candidate),
    };
  }

  if (
    target.initialConsonant === null ||
    candidate.initialConsonant === null ||
    target.initialConsonant !== candidate.initialConsonant
  ) {
    return null;
  }
  return {
    matched: candidate.initialConsonant,
    richness: getConsonantAttackPrefixLength(target, candidate),
  };
}

function compareCandidates(a: CandidateMatch, b: CandidateMatch): number {
  if (a.exact !== b.exact) return b.exact - a.exact;
  if (a.richness !== b.richness) return b.richness - a.richness;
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

function getTargetKey(
  mode: RhymeMode,
  target: PhonAnalysis,
): string | null {
  if (mode === "rimes") return target.rhymeKey;
  if (mode === "assonances") return target.assonanceKey;
  return target.initialConsonant;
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
      query,
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const targetAnalyses: PhonAnalysis[] = [];
  for (const entry of entries) {
    if (entry.word === normalizedQuery) {
      targetAnalyses.push(analyzePhone(entry.phon));
    }
  }

  if (targetAnalyses.length === 0) {
    return buildEmptyResult(
      options,
      "phonetics_unavailable",
      query,
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const usableTargets = targetAnalyses.filter(
    (target) => getTargetKey(options.mode, target) !== null,
  );
  if (usableTargets.length === 0) {
    return buildEmptyResult(
      options,
      "no_key",
      query,
      normalizedQuery,
      syllableFilter,
      pageSize,
    );
  }

  const candidates: CandidateMatch[] = [];
  for (const entry of entries) {
    if (entry.word === normalizedQuery) continue;

    const analysis = analyzePhone(entry.phon);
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
      const exact = entry.phon === target.phon ? 1 : 0;
      if (
        bestMatch === null ||
        exact > bestExact ||
        (exact === bestExact && match.richness > bestMatch.richness)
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
      matched: candidate.matched,
      rhymeSyllables: candidate.rhymeSyllables,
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
