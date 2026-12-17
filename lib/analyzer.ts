import { normalizeWord } from "./normalize";
import { getRhymeKey, searchRhymes } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const RHYME_COLOR_COUNT = 10;
export const RHYME_SUGGESTION_LIMIT = 12;
export const PREFIX_SUGGESTION_LIMIT = 10;

const WORD_PATTERN = /[a-zA-Zàâäéèêëïîôöùûüÿçœæ'-]+/g;
const LETTER_PATTERN = /[a-zA-Zàâäéèêëïîôöùûüÿçœæ]/;
const VOWEL_CHARACTERS = new Set(
  Array.from("aàâäeéèêëiîïoôöuùûüyÿœæ"),
);
const ELISION_PREFIXES = new Set([
  "c",
  "d",
  "j",
  "l",
  "m",
  "n",
  "s",
  "t",
  "qu",
  "jusqu",
  "lorsqu",
  "puisqu",
  "quoiqu",
  "quelqu",
  "presqu",
]);

export interface WordSpan {
  raw: string;
  start: number;
  end: number;
}

export interface AnalyzedWord {
  id: string;
  start: number;
  end: number;
  raw: string;
  normalized: string;
  known: boolean;
  phon: string | null;
  rhymeKey: string | null;
  syllables: number | null;
  groupId: number | null;
  colorIndex: number | null;
  highlightStart: number | null;
  highlightEnd: number | null;
}

export interface AnalyzedLine {
  index: number;
  syllables: number;
  unknownCount: number;
}

export interface RhymeGroup {
  id: number;
  rhymeKey: string;
  colorIndex: number;
  wordIds: string[];
}

export interface TextAnalysis {
  text: string;
  words: AnalyzedWord[];
  lines: AnalyzedLine[];
  groups: RhymeGroup[];
  totalSyllables: number;
  unknownCount: number;
}

export type SuggestionStatus =
  | "ok"
  | "empty_target"
  | "phonetics_unavailable"
  | "no_key";

export interface RhymeSuggestion {
  word: string;
  phon: string;
  syllables: number;
}

export interface SuggestionResult {
  status: SuggestionStatus;
  normalizedTarget: string;
  targetPhon: string | null;
  targetRhymeKey: string | null;
  suggestions: RhymeSuggestion[];
  completions: RhymeSuggestion[];
}

function indexEntries(entries: readonly DictionaryEntry[]): Map<string, DictionaryEntry> {
  const entriesByWord = new Map<string, DictionaryEntry>();
  for (const entry of entries) {
    if (!entriesByWord.has(entry.word)) {
      entriesByWord.set(entry.word, entry);
    }
  }
  return entriesByWord;
}

export function extractWordSpans(text: string): WordSpan[] {
  const scanText = text.toLowerCase();
  const spans: WordSpan[] = [];
  for (const match of scanText.matchAll(WORD_PATTERN)) {
    const start = match.index ?? 0;
    const raw = text.slice(start, start + match[0].length);
    if (!LETTER_PATTERN.test(match[0])) continue;
    spans.push({ raw, start, end: start + match[0].length });
  }
  return spans;
}

function splitToken(
  span: WordSpan,
  entriesByWord: ReadonlyMap<string, DictionaryEntry>,
): WordSpan[] {
  if (entriesByWord.has(normalizeWord(span.raw))) return [span];
  if (!span.raw.includes("'") && !span.raw.includes("-")) return [span];

  const spanScan = span.raw.toLowerCase();
  const parts: WordSpan[] = [];
  let partStart = 0;
  for (let index = 0; index <= span.raw.length; index += 1) {
    const isSeparator =
      index < span.raw.length &&
      (span.raw[index] === "'" || span.raw[index] === "-");
    if (index !== span.raw.length && !isSeparator) continue;

    const partRaw = span.raw.slice(partStart, index);
    const partScan = spanScan.slice(partStart, index);
    if (partRaw.length > 0 && LETTER_PATTERN.test(partScan)) {
      const normalizedPart = normalizeWord(partRaw);
      const isElided =
        isSeparator &&
        span.raw[index] === "'" &&
        ELISION_PREFIXES.has(normalizedPart);
      if (!isElided) {
        parts.push({
          raw: partRaw,
          start: span.start + partStart,
          end: span.start + index,
        });
      }
    }
    partStart = index + 1;
  }
  return parts;
}

export function getRhymeSurfaceStart(word: string): number {
  const normalized = word.toLowerCase();
  const groups: Array<{ start: number; end: number }> = [];
  let groupStart = -1;

  for (let index = 0; index < normalized.length; index += 1) {
    const isVowel = VOWEL_CHARACTERS.has(normalized[index]);
    if (isVowel && groupStart === -1) groupStart = index;
    if ((!isVowel || index === normalized.length - 1) && groupStart !== -1) {
      groups.push({
        start: groupStart,
        end: isVowel ? index + 1 : index,
      });
      groupStart = -1;
    }
  }

  if (groups.length === 0) return 0;

  let groupIndex = groups.length - 1;
  const lastGroup = groups[groupIndex];
  const isSingleFinalE =
    lastGroup.end - lastGroup.start === 1 &&
    normalized[lastGroup.start] === "e";
  const remainder = normalized.slice(lastGroup.end);
  if (
    isSingleFinalE &&
    groupIndex > 0 &&
    (remainder === "" || remainder === "s" || remainder === "x")
  ) {
    groupIndex -= 1;
  }
  return groups[groupIndex].start;
}

function buildLineStarts(text: string): number[] {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\r") {
      if (text[index + 1] === "\n") index += 1;
      starts.push(index + 1);
    } else if (text[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

export function analyzeText(
  entries: readonly DictionaryEntry[],
  text: string,
): TextAnalysis {
  const entriesByWord = indexEntries(entries);
  const words: AnalyzedWord[] = [];

  for (const span of extractWordSpans(text)) {
    for (const part of splitToken(span, entriesByWord)) {
      const normalized = normalizeWord(part.raw);
      const entry = entriesByWord.get(normalized);
      const known = entry !== undefined;
      words.push({
        id: `${part.start}-${part.end}`,
        start: part.start,
        end: part.end,
        raw: part.raw,
        normalized,
        known,
        phon: entry ? entry.phon : null,
        rhymeKey: entry ? getRhymeKey(entry.phon) : null,
        syllables: entry ? entry.syllables : null,
        groupId: null,
        colorIndex: null,
        highlightStart: null,
        highlightEnd: null,
      });
    }
  }

  const lineStarts = buildLineStarts(text);
  const lines: AnalyzedLine[] = lineStarts.map((_, index) => ({
    index,
    syllables: 0,
    unknownCount: 0,
  }));

  let lineIndex = 0;
  let totalSyllables = 0;
  let unknownCount = 0;
  for (const word of words) {
    while (
      lineIndex + 1 < lineStarts.length &&
      lineStarts[lineIndex + 1] <= word.start
    ) {
      lineIndex += 1;
    }
    if (word.syllables === null) {
      lines[lineIndex].unknownCount += 1;
      unknownCount += 1;
    } else {
      lines[lineIndex].syllables += word.syllables;
      totalSyllables += word.syllables;
    }
  }

  const indicesByKey = new Map<string, number[]>();
  words.forEach((word, index) => {
    if (!word.known || word.rhymeKey === null) return;
    const indices = indicesByKey.get(word.rhymeKey);
    if (indices) {
      indices.push(index);
    } else {
      indicesByKey.set(word.rhymeKey, [index]);
    }
  });

  const groups: RhymeGroup[] = [];
  for (const [rhymeKey, indices] of indicesByKey) {
    if (indices.length < 2) continue;
    const groupId = groups.length;
    const colorIndex = groupId % RHYME_COLOR_COUNT;
    const wordIds: string[] = [];
    for (const index of indices) {
      const word = words[index];
      const highlightStart = word.start + getRhymeSurfaceStart(word.raw);
      words[index] = {
        ...word,
        groupId,
        colorIndex,
        highlightStart,
        highlightEnd: word.end,
      };
      wordIds.push(word.id);
    }
    groups.push({ id: groupId, rhymeKey, colorIndex, wordIds });
  }

  return {
    text,
    words,
    lines,
    groups,
    totalSyllables,
    unknownCount,
  };
}

function toSuggestion(entry: RhymeSuggestion): RhymeSuggestion {
  return {
    word: entry.word,
    phon: entry.phon,
    syllables: entry.syllables,
  };
}

function comparePrefixCandidates(
  rankByWord: ReadonlyMap<string, number>,
  a: DictionaryEntry,
  b: DictionaryEntry,
): number {
  const aRank = rankByWord.get(a.word);
  const bRank = rankByWord.get(b.word);
  if (aRank !== undefined || bRank !== undefined) {
    if (aRank === undefined) return 1;
    if (bRank === undefined) return -1;
    if (aRank !== bRank) return aRank - bRank;
  }
  if (a.frequency !== b.frequency) return b.frequency - a.frequency;
  if (a.word !== b.word) return a.word < b.word ? -1 : 1;
  if (a.phon !== b.phon) return a.phon < b.phon ? -1 : 1;
  return a.syllables - b.syllables;
}

export function suggestRhymes(
  entries: readonly DictionaryEntry[],
  target: string,
  prefix = "",
): SuggestionResult {
  const normalizedTarget = normalizeWord(target);
  const normalizedPrefix = normalizeWord(prefix);
  if (normalizedTarget.length === 0) {
    return {
      status: "empty_target",
      normalizedTarget,
      targetPhon: null,
      targetRhymeKey: null,
      suggestions: [],
      completions: [],
    };
  }

  const entriesByWord = indexEntries(entries);
  const targetEntry = entriesByWord.get(normalizedTarget) ?? null;
  const searchPageSize = normalizedPrefix.length > 0 ? entries.length : RHYME_SUGGESTION_LIMIT;
  const search = targetEntry
    ? searchRhymes(entries, normalizedTarget, {
        mode: "rimes",
        page: 1,
        pageSize: searchPageSize,
      })
    : null;

  let status: SuggestionStatus = "phonetics_unavailable";
  if (search?.status === "ok") {
    status = "ok";
  } else if (search?.status === "no_key") {
    status = "no_key";
  } else if (search?.status === "empty_query") {
    status = "empty_target";
  }

  const rankedMatches = search?.status === "ok" ? search.results : [];
  const targetPhon = search?.targetPhon ?? targetEntry?.phon ?? null;
  const targetRhymeKey = targetPhon ? getRhymeKey(targetPhon) : null;
  const suggestions = rankedMatches
    .slice(0, RHYME_SUGGESTION_LIMIT)
    .map((match) =>
      toSuggestion({
        word: match.word,
        phon: match.phon,
        syllables: match.syllables,
      }),
    );

  let completions: RhymeSuggestion[] = [];
  if (normalizedPrefix.length > 0) {
    const rankByWord = new Map<string, number>();
    rankedMatches.forEach((match, index) => {
      if (!rankByWord.has(match.word)) rankByWord.set(match.word, index);
    });

    const candidates = entries.filter(
      (entry) =>
        entry.word !== normalizedTarget &&
        entry.word.startsWith(normalizedPrefix),
    );
    candidates.sort((a, b) => comparePrefixCandidates(rankByWord, a, b));

    const seenWords = new Set<string>();
    for (const candidate of candidates) {
      if (seenWords.has(candidate.word)) continue;
      seenWords.add(candidate.word);
      completions.push(
        toSuggestion({
          word: candidate.word,
          phon: candidate.phon,
          syllables: candidate.syllables,
        }),
      );
      if (completions.length >= PREFIX_SUGGESTION_LIMIT) break;
    }
  }

  return {
    status,
    normalizedTarget,
    targetPhon,
    targetRhymeKey,
    suggestions,
    completions,
  };
}
