import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import type { DictionaryEntry } from "./types";

export type RhymeMode = "rimes" | "assonances" | "alliterations";

export type RhymeGender = "feminine" | "masculine";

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
  gender?: RhymeGender | null;
  classical?: boolean;
  page?: number;
  pageSize?: number;
}

export interface RhymeSearchResult {
  status: RhymeSearchStatus;
  mode: RhymeMode;
  normalizedQuery: string;
  syllableFilter: number | null;
  gender: RhymeGender | null;
  classical: boolean;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  results: RhymeMatch[];
}

interface PhonAnalysis {
  phon: string;
  phonemes: string[];
  vowelPhonemes: string[];
  consonantPhonemes: string[];
  tonicIndex: number | null;
  tonicVowel: string | null;
  rhymeBlock: string[];
  rhymeKey: string | null;
  rhymeSyllables: number | null;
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
  let rhymeSyllables: number | null = null;
  let tonicVowel: string | null = null;

  if (tonicIndex !== null) {
    tonicVowel = phonemes[tonicIndex];
    rhymeBlock = phonemes.slice(tonicIndex);
    rhymeKey = rhymeBlock.join("");
    rhymeSyllables = rhymeBlock.filter(isVowel).length;
  } else if (finalSchwa) {
    rhymeBlock = ["°"];
    rhymeKey = "°";
    rhymeSyllables = 1;
  }

  return {
    phon,
    phonemes,
    vowelPhonemes: phonemes.filter(isVowel),
    consonantPhonemes: phonemes.filter(isConsonant),
    tonicIndex,
    tonicVowel,
    rhymeBlock,
    rhymeKey,
    rhymeSyllables,
  };
}

export function getLastVowelPhoneme(phon: string): string | null {
  return analyzePhone(phon).tonicVowel;
}

function getGenderFromPhonemes(phonemes: readonly string[]): RhymeGender | null {
  const lastPhoneme = phonemes[phonemes.length - 1];
  if (lastPhoneme === undefined) return null;
  return lastPhoneme === "°" ? "feminine" : "masculine";
}

export function getRhymeGender(phon: string): RhymeGender | null {
  return getGenderFromPhonemes(tokenizePhonemes(phon));
}

export function getRhymeKey(phon: string): string | null {
  return analyzePhone(phon).rhymeKey;
}

export function getVowelPhonemes(phon: string): string[] {
  return analyzePhone(phon).vowelPhonemes;
}

export function getConsonantPhonemes(phon: string): string[] {
  return analyzePhone(phon).consonantPhonemes;
}

export function getRhymeSyllables(phon: string): number | null {
  return analyzePhone(phon).rhymeSyllables;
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

function commonSubsequence(
  target: readonly string[],
  candidate: readonly string[],
): string[] {
  const rows = target.length + 1;
  const columns = candidate.length + 1;
  const lengths: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(columns).fill(0),
  );

  for (let targetIndex = 1; targetIndex < rows; targetIndex += 1) {
    for (let candidateIndex = 1; candidateIndex < columns; candidateIndex += 1) {
      lengths[targetIndex][candidateIndex] =
        target[targetIndex - 1] === candidate[candidateIndex - 1]
          ? lengths[targetIndex - 1][candidateIndex - 1] + 1
          : Math.max(
              lengths[targetIndex - 1][candidateIndex],
              lengths[targetIndex][candidateIndex - 1],
            );
    }
  }

  const sequence: string[] = [];
  let targetIndex = target.length;
  let candidateIndex = candidate.length;
  while (targetIndex > 0 && candidateIndex > 0) {
    if (target[targetIndex - 1] === candidate[candidateIndex - 1]) {
      sequence.push(target[targetIndex - 1]);
      targetIndex -= 1;
      candidateIndex -= 1;
    } else if (
      lengths[targetIndex - 1][candidateIndex] >=
      lengths[targetIndex][candidateIndex - 1]
    ) {
      targetIndex -= 1;
    } else {
      candidateIndex -= 1;
    }
  }

  return sequence.reverse();
}

function getClassicalRhymeKey(analysis: PhonAnalysis): string | null {
  if (analysis.rhymeKey === null) return null;
  return analysis.rhymeKey.endsWith("°")
    ? analysis.rhymeKey.slice(0, -1)
    : analysis.rhymeKey;
}

function evaluatePair(
  mode: RhymeMode,
  target: PhonAnalysis,
  candidate: PhonAnalysis,
  classical: boolean,
): PairMatch | null {
  if (mode === "rimes") {
    const targetGender = getGenderFromPhonemes(target.phonemes);
    const useClassical = classical && targetGender !== null;
    const targetKey = useClassical
      ? getClassicalRhymeKey(target)
      : target.rhymeKey;
    const candidateKey = useClassical
      ? getClassicalRhymeKey(candidate)
      : candidate.rhymeKey;
    if (targetKey === null || candidateKey === null || targetKey !== candidateKey) {
      return null;
    }
    if (useClassical) {
      const candidateGender = getGenderFromPhonemes(candidate.phonemes);
      if (candidateGender === null || candidateGender === targetGender) return null;
    }
    return {
      matched: candidateKey,
      richness:
        commonPrefixLength(target.rhymeBlock, candidate.rhymeBlock) +
        getSupportLength(target, candidate),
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
  normalizedQuery: string,
  syllableFilter: number | null,
  gender: RhymeGender | null,
  classical: boolean,
  pageSize: number,
): RhymeSearchResult {
  return {
    status,
    mode: options.mode,
    normalizedQuery,
    syllableFilter,
    gender,
    classical,
    total: 0,
    page: 1,
    pageSize,
    totalPages: 0,
    results: [],
  };
}

function isTargetUsable(mode: RhymeMode, target: PhonAnalysis): boolean {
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
  const gender =
    options.gender === "feminine" || options.gender === "masculine"
      ? options.gender
      : null;
  const classical = options.mode === "rimes" && options.classical === true;

  if (normalizedQuery.length === 0) {
    return buildEmptyResult(
      options,
      "empty_query",
      normalizedQuery,
      syllableFilter,
      gender,
      classical,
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
      normalizedQuery,
      syllableFilter,
      gender,
      classical,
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
      gender,
      classical,
      pageSize,
    );
  }

  const candidates: CandidateMatch[] = [];
  const classicalActive =
    classical &&
    usableTargets.some(
      (target) => getGenderFromPhonemes(target.phonemes) !== null,
    );
  for (const entry of entries) {
    if (entry.word === normalizedQuery) continue;

    const analysis = analyzePhone(entry.phon);
    if (
      !classicalActive &&
      gender !== null &&
      getGenderFromPhonemes(analysis.phonemes) !== gender
    ) {
      continue;
    }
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
      const match = evaluatePair(options.mode, target, analysis, classical);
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
    normalizedQuery,
    syllableFilter,
    gender,
    classical,
    total,
    page,
    pageSize,
    totalPages,
    results,
  };
}
