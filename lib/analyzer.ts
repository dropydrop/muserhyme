import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import { getRhymeKey, searchRhymes } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const RHYME_COLOR_COUNT = 10;
export const RHYME_SUGGESTION_LIMIT = 12;
export const PREFIX_SUGGESTION_LIMIT = 10;
export const LOCAL_RHYME_LINE_WINDOW = 4;
export const SOUND_DEVICE_WORD_LIMIT_PER_TYPE = 2;
export const SOUND_DEVICE_GROUP_LIMIT_PER_LINE = SOUND_DEVICE_WORD_LIMIT_PER_TYPE;
export const ASSONANCE_GROUP_LIMIT_PER_LINE = 4;
export const ALLITERATION_GROUP_LIMIT_PER_LINE = 6;
export const SOUND_DEVICE_LINE_WINDOW = 2;
export const WEAK_RHYME_KEYS: ReadonlySet<string> = new Set([
  "°",
  "e",
  "a",
  "i",
  "@",
  "§",
]);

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
const FUNCTION_WORDS = new Set([
  "a",
  "ai",
  "as",
  "au",
  "aux",
  "avec",
  "avez",
  "avons",
  "ayant",
  "ce",
  "cet",
  "cette",
  "ces",
  "chez",
  "comme",
  "dans",
  "de",
  "des",
  "du",
  "elle",
  "elles",
  "en",
  "entre",
  "es",
  "est",
  "et",
  "etes",
  "eu",
  "eue",
  "eues",
  "eus",
  "eut",
  "eux",
  "il",
  "ils",
  "je",
  "la",
  "le",
  "les",
  "leur",
  "leurs",
  "lui",
  "ma",
  "mais",
  "me",
  "mes",
  "moi",
  "mon",
  "ne",
  "ni",
  "nos",
  "notre",
  "nous",
  "on",
  "ont",
  "ou",
  "par",
  "pas",
  "plus",
  "pour",
  "qu",
  "que",
  "qui",
  "quoi",
  "sa",
  "sans",
  "se",
  "ses",
  "si",
  "son",
  "sont",
  "sous",
  "suis",
  "sur",
  "ta",
  "te",
  "tes",
  "toi",
  "ton",
  "tous",
  "tout",
  "tu",
  "un",
  "une",
  "vos",
  "votre",
  "vous",
  "y",
]);
const G2P_VOWEL_LETTERS = new Set(["a", "e", "i", "o", "u", "y"]);
const G2P_VOWEL_PHONEMES = new Set([
  "a",
  "i",
  "y",
  "u",
  "o",
  "O",
  "e",
  "E",
  "°",
  "2",
  "9",
  "5",
  "1",
  "@",
  "§",
  "3",
]);

export type PhonSource = "dictionary" | "estimated";
export type SoundDeviceType = "assonance" | "alliteration";

export interface AnalyzeOptions {
  includeWeakRhymes?: boolean;
  includeSoundDevices?: boolean;
  showSoundDevices?: boolean;
  includeAssonances?: boolean;
  includeAlliterations?: boolean;
  estimatedWords?: readonly string[];
}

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
  phonSource: PhonSource | null;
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

export interface SoundDeviceHighlight {
  wordId: string;
  start: number;
  end: number;
  phoneme: string;
}

export interface SoundDeviceGroup {
  id: number;
  type: SoundDeviceType;
  lineIndex: number;
  wordIds: string[];
  matchedPhonemes: string[];
  highlights: SoundDeviceHighlight[];
}

export interface TextAnalysis {
  text: string;
  words: AnalyzedWord[];
  lines: AnalyzedLine[];
  groups: RhymeGroup[];
  soundDevices: SoundDeviceGroup[];
  assonances: SoundDeviceGroup[];
  alliterations: SoundDeviceGroup[];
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
  prefixKnown: boolean;
}

interface DictionaryLookup {
  exact: Map<string, DictionaryEntry>;
  folded: Map<string, DictionaryEntry[]>;
  accentless: Map<string, DictionaryEntry[]>;
}

const LOOKUP_CACHE = new WeakMap<
  readonly DictionaryEntry[],
  DictionaryLookup
>();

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

function foldLigatures(value: string): string {
  return value
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae");
}

function stripDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}

function chooseBestEntry(entries: readonly DictionaryEntry[]): DictionaryEntry {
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

function getDictionaryLookup(
  entries: readonly DictionaryEntry[],
): DictionaryLookup {
  const cached = LOOKUP_CACHE.get(entries);
  if (cached) return cached;

  const exact = new Map<string, DictionaryEntry>();
  const folded = new Map<string, DictionaryEntry[]>();
  const accentless = new Map<string, DictionaryEntry[]>();
  for (const entry of entries) {
    const normalized = normalizeWord(entry.word);
    if (!exact.has(normalized)) exact.set(normalized, entry);
    const foldedWord = foldLigatures(normalized);
    addToEntryList(folded, foldedWord, entry);
    addToEntryList(accentless, stripDiacritics(foldedWord), entry);
  }

  const lookup = { exact, folded, accentless };
  LOOKUP_CACHE.set(entries, lookup);
  return lookup;
}

function findDictionaryEntry(
  lookup: DictionaryLookup,
  word: string,
): DictionaryEntry | null {
  const normalized = normalizeWord(word);
  const exact = lookup.exact.get(normalized);
  if (exact) return exact;

  const foldedKey = foldLigatures(normalized);
  const foldedMatches = lookup.folded.get(foldedKey);
  if (foldedMatches && foldedMatches.length > 0) {
    return chooseBestEntry(foldedMatches);
  }

  const withoutAccents = lookup.accentless.get(stripDiacritics(foldedKey));
  if (!withoutAccents || withoutAccents.length === 0) return null;
  if (withoutAccents.length === 1) return withoutAccents[0];

  const keys = withoutAccents.map((entry) => getRhymeKey(entry.phon));
  const firstKey = keys[0];
  if (firstKey === null || keys.some((key) => key !== firstKey)) return null;
  return chooseBestEntry(withoutAccents);
}

export function isWeakRhymeKey(rhymeKey: string | null): boolean {
  return rhymeKey !== null && WEAK_RHYME_KEYS.has(rhymeKey);
}

interface MappedG2PText {
  letters: string;
  spans: Array<{ start: number; end: number }>;
}

function getMappedG2PText(word: string): MappedG2PText {
  const lower = normalizeWord(word);
  let letters = "";
  const spans: Array<{ start: number; end: number }> = [];
  for (let index = 0; index < lower.length; index += 1) {
    const character = lower[index];
    let mapped: string;
    if (character === "œ") mapped = "oe";
    else if (character === "æ") mapped = "ae";
    else if (character === "ç") mapped = "s";
    else if (character === "é") mapped = "E";
    else {
      mapped = character
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    }
    for (const output of Array.from(mapped)) {
      if (/^[a-zE]$/.test(output)) {
        letters += output;
        spans.push({ start: index, end: index + 1 });
      }
    }
  }
  return { letters, spans };
}

function normalizeForG2P(word: string): string {
  return getMappedG2PText(word).letters;
}

function isG2PVowelLetter(character: string | undefined): boolean {
  return character !== undefined && G2P_VOWEL_LETTERS.has(character);
}

interface G2PUnit {
  phonemes: string;
  start: number;
  end: number;
}

function scanG2PAligned(
  letters: string,
  virtualNextVowel = false,
): G2PUnit[] {
  const units: G2PUnit[] = [];
  const length = letters.length;

  function add(phonemes: string, start: number, end: number): void {
    if (phonemes.length > 0) {
      units.push({ phonemes, start, end });
    }
  }

  function nasalBlocked(index: number, width: number, nasalLetter: string): boolean {
    const next = letters[index + width];
    if (next === undefined) return false;
    return isG2PVowelLetter(next) || next === nasalLetter;
  }

  for (let index = 0; index < length; ) {
    const character = letters[index];
    const rest = letters.slice(index);

    if (rest.startsWith("oeil")) {
      add("9j", index, index + 4);
      index += 4;
      continue;
    }
    if (rest.startsWith("oeu")) {
      add("2", index, index + 3);
      index += 3;
      continue;
    }
    if (rest.startsWith("eau")) {
      add("o", index, index + 3);
      index += 3;
      continue;
    }
    if (rest.startsWith("oin")) {
      add("w1", index, index + 3);
      index += 3;
      continue;
    }
    if (
      (rest.startsWith("ain") || rest.startsWith("ein")) &&
      !nasalBlocked(index, 3, "n")
    ) {
      add("1", index, index + 3);
      index += 3;
      continue;
    }
    if (
      (rest.startsWith("an") ||
        rest.startsWith("am") ||
        rest.startsWith("en") ||
        rest.startsWith("em")) &&
      !nasalBlocked(index, 2, rest[1])
    ) {
      add("@", index, index + 2);
      index += 2;
      continue;
    }
    if (
      (rest.startsWith("on") || rest.startsWith("om")) &&
      !nasalBlocked(index, 2, rest[1])
    ) {
      add("§", index, index + 2);
      index += 2;
      continue;
    }
    if (
      (rest.startsWith("in") ||
        rest.startsWith("im") ||
        rest.startsWith("un") ||
        rest.startsWith("um")) &&
      !nasalBlocked(index, 2, rest[1])
    ) {
      add("1", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("ien")) {
      add("j1", index, index + 3);
      index += 3;
      continue;
    }
    if (rest.startsWith("ch")) {
      add("S", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("ph")) {
      add("f", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("th")) {
      add("t", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("gn")) {
      add("N", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("qu")) {
      add("k", index, index + 2);
      index += 2;
      continue;
    }
    if (
      rest.startsWith("gu") &&
      isG2PVowelLetter(letters[index + 2])
    ) {
      add("g", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("ill")) {
      const previous = letters[index - 1];
      add(
        previous !== undefined && !isG2PVowelLetter(previous) ? "ij" : "j",
        index,
        index + 3,
      );
      index += 3;
      continue;
    }
    if (rest.startsWith("tion")) {
      add("sj§", index, index + 4);
      index += 4;
      continue;
    }
    if (rest.startsWith("ou")) {
      add("u", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("oi")) {
      add("wa", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("au")) {
      add("o", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("eu") || rest.startsWith("oe")) {
      add("2", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("ai") || rest.startsWith("ei")) {
      add("E", index, index + 2);
      index += 2;
      continue;
    }
    if (rest.startsWith("ui")) {
      add("8i", index, index + 2);
      index += 2;
      continue;
    }

    if (character === "E") {
      add("e", index, index + 1);
      index += 1;
      continue;
    }

    if (isG2PVowelLetter(character)) {
      if (character === "e" && index === length - 1) {
        if (length <= 2) {
          add("°", index, index + 1);
        } else if (
          !virtualNextVowel &&
          length <= 3 &&
          !/[aeiouy]/i.test(letters.slice(0, -1))
        ) {
          add("°", index, index + 1);
        }
        index += 1;
        continue;
      }
      if (character === "a") add("a", index, index + 1);
      else if (character === "e") add("e", index, index + 1);
      else if (character === "i" || character === "y") {
        add("i", index, index + 1);
      } else if (character === "o") add("o", index, index + 1);
      else if (character === "u") add("y", index, index + 1);
      index += 1;
      continue;
    }

    const nextCharacter = letters[index + 1];
    const isDouble =
      nextCharacter === character && character !== "c" && character !== "g";
    const step = isDouble ? 2 : 1;
    const effectiveNext = isDouble ? letters[index + 2] : nextCharacter;

    if (character === "c") {
      add(
        effectiveNext === "e" ||
          effectiveNext === "i" ||
          effectiveNext === "y" ||
          (index === length - 1 && virtualNextVowel)
          ? "s"
          : "k",
        index,
        index + 1,
      );
    } else if (character === "g") {
      add(
        effectiveNext === "e" ||
          effectiveNext === "i" ||
          effectiveNext === "y" ||
          (index === length - 1 && virtualNextVowel)
          ? "Z"
          : "g",
        index,
        index + 1,
      );
    } else if (character === "b") add("b", index, index + step);
    else if (character === "d") add("d", index, index + step);
    else if (character === "f") add("f", index, index + step);
    else if (character === "j") add("Z", index, index + step);
    else if (character === "k") add("k", index, index + step);
    else if (character === "l") add("l", index, index + step);
    else if (character === "m") add("m", index, index + step);
    else if (character === "n") add("n", index, index + step);
    else if (character === "p") add("p", index, index + step);
    else if (character === "q") add("k", index, index + step);
    else if (character === "r") add("R", index, index + step);
    else if (character === "s") {
      const previous = letters[index - 1];
      const betweenVowels =
        isG2PVowelLetter(previous) &&
        (isG2PVowelLetter(effectiveNext) ||
          (index === length - 1 && virtualNextVowel));
      add(
        !isDouble && betweenVowels ? "z" : "s",
        index,
        index + step,
      );
    } else if (character === "t") add("t", index, index + step);
    else if (character === "v") add("v", index, index + step);
    else if (character === "w") add("w", index, index + step);
    else if (character === "x") add("ks", index, index + step);
    else if (character === "z") add("z", index, index + step);
    index += step;
  }

  const hasVowel = units.some((unit) =>
    Array.from(unit.phonemes).some((phoneme) =>
      G2P_VOWEL_PHONEMES.has(phoneme),
    ),
  );
  if (units.length > 0 && !hasVowel && letters.endsWith("e")) {
    add("°", length - 1, length);
  }
  return units;
}

function scanG2P(letters: string, virtualNextVowel = false): string {
  return scanG2PAligned(letters, virtualNextVowel)
    .map((unit) => unit.phonemes)
    .join("");
}

export function estimatePhon(word: string): string {
  let letters = normalizeForG2P(word);
  if (!letters) return "";

  if (letters.length >= 4 && letters.endsWith("er")) {
    const stem = letters.slice(0, -2);
    return `${scanG2P(stem, true)}e`;
  }
  if (letters.length >= 3 && letters.endsWith("ez")) {
    const stem = letters.slice(0, -2);
    return `${scanG2P(stem, true)}e`;
  }

  const stripped = letters.replace(/[stdxzgp]+$/, "");
  if (stripped.length > 0) letters = stripped;
  return scanG2P(letters);
}

export function estimatePronunciation(word: string): string {
  return estimatePhon(word);
}

interface PhonemeRange {
  start: number;
  end: number;
}

interface EstimatedPhonemeUnit extends PhonemeRange {
  phoneme: string;
}

interface SoundDeviceScan {
  phonemes: string[];
  ranges: PhonemeRange[];
  vowelPhonemeIndices: number[];
  consonantPhonemeIndices: number[];
  rhymeStartIndex: number;
}

interface EligibleSoundWord {
  word: AnalyzedWord;
  index: number;
  lineIndex: number;
  scan: SoundDeviceScan;
  isFunction: boolean;
}

interface SoundDeviceCandidate {
  type: SoundDeviceType;
  aIndex: number;
  bIndex: number;
  lineA: number;
  lineB: number;
  wordIds: string[];
  matchedPhonemes: string[];
  highlights: SoundDeviceHighlight[];
  score: number;
}

function getEstimatedPhonemeUnits(word: string): EstimatedPhonemeUnit[] {
  const mapped = getMappedG2PText(word);
  const letters = mapped.letters;
  if (letters.length === 0) return [];

  let g2pUnits: G2PUnit[];
  if (letters.length >= 4 && letters.endsWith("er")) {
    g2pUnits = [
      ...scanG2PAligned(letters.slice(0, -2), true),
      { phonemes: "e", start: letters.length - 2, end: letters.length },
    ];
  } else if (letters.length >= 3 && letters.endsWith("ez")) {
    g2pUnits = [
      ...scanG2PAligned(letters.slice(0, -2), true),
      { phonemes: "e", start: letters.length - 2, end: letters.length },
    ];
  } else {
    const stripped = letters.replace(/[stdxzgp]+$/, "");
    g2pUnits = scanG2PAligned(stripped.length > 0 ? stripped : letters);
  }

  const units: EstimatedPhonemeUnit[] = [];
  for (const unit of g2pUnits) {
    const start = mapped.spans[unit.start]?.start ?? 0;
    const end =
      mapped.spans[Math.max(unit.start, unit.end - 1)]?.end ?? word.length;
    for (const phoneme of tokenizePhonemes(unit.phonemes)) {
      units.push({ phoneme, start, end });
    }
  }
  return units;
}

function longestCommonSubsequencePairs(
  a: readonly string[],
  b: readonly string[],
): Array<[number, number]> {
  const dp = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      pairs.push([i - 1, j - 1]);
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }
  return pairs.reverse();
}

function alignPhonemeRanges(word: string, phon: string): PhonemeRange[] {
  const actual = tokenizePhonemes(phon);
  if (actual.length === 0) return [];
  const estimated = getEstimatedPhonemeUnits(word);
  if (estimated.length === 0) {
    return actual.map(() => ({ start: 0, end: word.length }));
  }
  const estimatedPhonemes = estimated.map((unit) => unit.phoneme);
  if (
    actual.length === estimatedPhonemes.length &&
    actual.every((phoneme, index) => phoneme === estimatedPhonemes[index])
  ) {
    return estimated.map((unit) => ({ start: unit.start, end: unit.end }));
  }

  const pairs = longestCommonSubsequencePairs(actual, estimatedPhonemes);
  const assigned = new Array<number | null>(actual.length).fill(null);
  for (const [actualIndex, estimatedIndex] of pairs) {
    assigned[actualIndex] = estimatedIndex;
  }

  for (let actualIndex = 0; actualIndex < actual.length; actualIndex += 1) {
    if (assigned[actualIndex] !== null) continue;
    let previousPair: [number, number] | null = null;
    let nextPair: [number, number] | null = null;
    for (const pair of pairs) {
      if (pair[0] < actualIndex) previousPair = pair;
      if (pair[0] > actualIndex) {
        nextPair = pair;
        break;
      }
    }
    let target: number;
    if (previousPair && nextPair) {
      target = Math.round(
        previousPair[1] +
          ((nextPair[1] - previousPair[1]) *
            (actualIndex - previousPair[0])) /
            (nextPair[0] - previousPair[0]),
      );
    } else if (previousPair) {
      target = previousPair[1] + (actualIndex - previousPair[0]);
    } else if (nextPair) {
      target = nextPair[1] - (nextPair[0] - actualIndex);
    } else {
      target = Math.round(
        (actualIndex * (estimated.length - 1)) /
          Math.max(1, actual.length - 1),
      );
    }
    target = Math.max(0, Math.min(estimated.length - 1, target));
    const wantedClass = getPhonemeClass(actual[actualIndex]);
    let bestIndex = target;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let candidate = 0; candidate < estimated.length; candidate += 1) {
      const candidateUnit = estimated[candidate];
      const classPenalty =
        getPhonemeClass(candidateUnit.phoneme) === wantedClass ? 0 : 100;
      const valueBonus =
        candidateUnit.phoneme === actual[actualIndex] ? -20 : 0;
      const score =
        Math.abs(candidate - target) + classPenalty + valueBonus;
      if (score < bestScore) {
        bestScore = score;
        bestIndex = candidate;
      }
    }
    assigned[actualIndex] = bestIndex;
  }

  const wordLength = word.length;
  return assigned.map((estimatedIndex) => {
    const unit = estimated[estimatedIndex ?? 0];
    const start = Math.max(0, Math.min(wordLength, unit.start));
    const end = Math.max(start, Math.min(wordLength, unit.end));
    return { start, end };
  });
}

function getRhymeStartIndex(
  phonemes: readonly string[],
  rhymeKey: string | null,
): number {
  if (!rhymeKey) return phonemes.length;
  for (let start = 0; start < phonemes.length; start += 1) {
    if (phonemes.slice(start).join("") === rhymeKey) return start;
  }
  return phonemes.length;
}

function getSoundDeviceScan(word: AnalyzedWord): SoundDeviceScan | null {
  if (!hasUsableSoundPhon(word) || !word.phon) return null;
  const phonemes = tokenizePhonemes(word.phon);
  const ranges = alignPhonemeRanges(word.raw, word.phon);
  const vowelPhonemeIndices: number[] = [];
  const consonantPhonemeIndices: number[] = [];
  phonemes.forEach((phoneme, index) => {
    const phonemeClass = getPhonemeClass(phoneme);
    if (phonemeClass === "vowel" && phoneme !== "°") {
      vowelPhonemeIndices.push(index);
    } else if (phonemeClass === "consonant") {
      consonantPhonemeIndices.push(index);
    }
  });
  return {
    phonemes,
    ranges,
    vowelPhonemeIndices,
    consonantPhonemeIndices,
    rhymeStartIndex: getRhymeStartIndex(phonemes, word.rhymeKey),
  };
}

export function isFunctionWord(word: string): boolean {
  const key = stripDiacritics(foldLigatures(normalizeWord(word)));
  return FUNCTION_WORDS.has(key);
}

function hasUsableSoundPhon(word: AnalyzedWord): boolean {
  return (
    word.phon !== null &&
    (word.phonSource === "dictionary" || word.phonSource === "estimated")
  );
}

function sharesRhymeLayer(
  a: EligibleSoundWord,
  b: EligibleSoundWord,
): boolean {
  return (
    (a.word.rhymeKey !== null && a.word.rhymeKey === b.word.rhymeKey) ||
    (a.word.groupId !== null && a.word.groupId === b.word.groupId)
  );
}

function getLineProximityBonus(lineA: number, lineB: number): number {
  const distance = Math.abs(lineA - lineB);
  if (distance === 0) return 3;
  if (distance === 1) return 2;
  return 0;
}

function getFunctionWeight(a: EligibleSoundWord, b: EligibleSoundWord): number {
  if (a.isFunction && b.isFunction) return 15;
  if (a.isFunction || b.isFunction) return 40;
  return 100;
}

function getCandidateLines(candidate: SoundDeviceCandidate): number[] {
  return candidate.lineA === candidate.lineB
    ? [candidate.lineA]
    : [candidate.lineA, candidate.lineB];
}

function compareSoundDeviceCandidates(
  a: SoundDeviceCandidate,
  b: SoundDeviceCandidate,
): number {
  if (b.score !== a.score) return b.score - a.score;
  if (a.aIndex !== b.aIndex) return a.aIndex - b.aIndex;
  if (a.bIndex !== b.bIndex) return a.bIndex - b.bIndex;
  return a.matchedPhonemes.join("").localeCompare(b.matchedPhonemes.join(""));
}

function buildAssonanceCandidate(
  a: EligibleSoundWord,
  b: EligibleSoundWord,
): SoundDeviceCandidate | null {
  const aVowelSequence = a.scan.vowelPhonemeIndices.map(
    (phonemeIndex) => a.scan.phonemes[phonemeIndex],
  );
  const bVowelSequence = b.scan.vowelPhonemeIndices.map(
    (phonemeIndex) => b.scan.phonemes[phonemeIndex],
  );
  const vowelPairs = longestCommonSubsequencePairs(
    aVowelSequence,
    bVowelSequence,
  );
  if (vowelPairs.length === 0) return null;
  if (a.isFunction && b.isFunction && vowelPairs.length < 2) return null;

  const matches = vowelPairs.map(([aVowelIndex, bVowelIndex]) => {
    const aPhonemeIndex = a.scan.vowelPhonemeIndices[aVowelIndex];
    const bPhonemeIndex = b.scan.vowelPhonemeIndices[bVowelIndex];
    return {
      phoneme: a.scan.phonemes[aPhonemeIndex],
      aPhonemeIndex,
      bPhonemeIndex,
      aInSuffix: aPhonemeIndex >= a.scan.rhymeStartIndex,
      bInSuffix: bPhonemeIndex >= b.scan.rhymeStartIndex,
    };
  });
  const highlights: SoundDeviceHighlight[] = [];
  for (const match of matches) {
    const aRange = a.scan.ranges[match.aPhonemeIndex];
    const bRange = b.scan.ranges[match.bPhonemeIndex];
    if (aRange) {
      highlights.push({
        wordId: a.word.id,
        start: aRange.start,
        end: aRange.end,
        phoneme: match.phoneme,
      });
    }
    if (bRange) {
      highlights.push({
        wordId: b.word.id,
        start: bRange.start,
        end: bRange.end,
        phoneme: match.phoneme,
      });
    }
  }

  const allInRhymeSuffix = matches.every(
    (match) => match.aInSuffix && match.bInSuffix,
  );
  let baseScore =
    matches.length * 10 +
    (allInRhymeSuffix ? 0 : 6) +
    getLineProximityBonus(a.lineIndex, b.lineIndex);
  if (sharesRhymeLayer(a, b)) baseScore -= 4;
  if (allInRhymeSuffix) baseScore -= 6;
  const score = Math.max(1, baseScore) * getFunctionWeight(a, b);

  return {
    type: "assonance",
    aIndex: a.index,
    bIndex: b.index,
    lineA: a.lineIndex,
    lineB: b.lineIndex,
    wordIds: [a.word.id, b.word.id],
    matchedPhonemes: matches.map((match) => match.phoneme),
    highlights,
    score,
  };
}

function buildAlliterationCandidate(
  a: EligibleSoundWord,
  b: EligibleSoundWord,
): SoundDeviceCandidate | null {
  if (a.isFunction && b.isFunction) return null;

  const aConsonants = a.scan.consonantPhonemeIndices;
  const bConsonants = b.scan.consonantPhonemeIndices;
  const functionPair = a.isFunction || b.isFunction;
  const rankLimit = functionPair
    ? 1
    : Math.min(aConsonants.length, bConsonants.length);
  const matches: Array<{
    phoneme: string;
    rank: number;
    aPhonemeIndex: number;
    bPhonemeIndex: number;
    aRange: PhonemeRange;
    bRange: PhonemeRange;
    aInSuffix: boolean;
    bInSuffix: boolean;
  }> = [];

  for (let rank = 0; rank < rankLimit; rank += 1) {
    const aPhonemeIndex = aConsonants[rank];
    const bPhonemeIndex = bConsonants[rank];
    const phoneme = a.scan.phonemes[aPhonemeIndex];
    if (phoneme !== b.scan.phonemes[bPhonemeIndex]) continue;
    const aRange = a.scan.ranges[aPhonemeIndex];
    const bRange = b.scan.ranges[bPhonemeIndex];
    if (!aRange || !bRange) continue;
    matches.push({
      phoneme,
      rank,
      aPhonemeIndex,
      bPhonemeIndex,
      aRange,
      bRange,
      aInSuffix: aPhonemeIndex >= a.scan.rhymeStartIndex,
      bInSuffix: bPhonemeIndex >= b.scan.rhymeStartIndex,
    });
  }
  if (matches.length === 0) return null;

  const highlights: SoundDeviceHighlight[] = [];
  for (const match of matches) {
    highlights.push({
      wordId: a.word.id,
      start: match.aRange.start,
      end: match.aRange.end,
      phoneme: match.phoneme,
    });
    highlights.push({
      wordId: b.word.id,
      start: match.bRange.start,
      end: match.bRange.end,
      phoneme: match.phoneme,
    });
  }

  const allInRhymeSuffix = matches.every(
    (match) => match.aInSuffix && match.bInSuffix,
  );
  const strength = matches.reduce(
    (total, match) =>
      total +
      (match.rank === 0
        ? 12
        : match.rank === 1
          ? 7
          : match.rank === 2
            ? 4
            : match.rank === 3
              ? 2
              : 1),
    0,
  );
  let baseScore =
    strength +
    (allInRhymeSuffix ? 0 : 4) +
    getLineProximityBonus(a.lineIndex, b.lineIndex);
  if (sharesRhymeLayer(a, b)) baseScore -= 4;
  if (allInRhymeSuffix) baseScore -= 6;
  const score = Math.max(1, baseScore) * getFunctionWeight(a, b);

  return {
    type: "alliteration",
    aIndex: a.index,
    bIndex: b.index,
    lineA: a.lineIndex,
    lineB: b.lineIndex,
    wordIds: [a.word.id, b.word.id],
    matchedPhonemes: Array.from(
      new Set(matches.map((match) => match.phoneme)),
    ),
    highlights,
    score,
  };
}

function selectSoundDeviceCandidates(
  candidates: readonly SoundDeviceCandidate[],
  lineLimit: number,
): SoundDeviceCandidate[] {
  const sorted = [...candidates].sort(compareSoundDeviceCandidates);
  const wordCounts = new Map<string, number>();
  const lineCounts = new Map<number, number>();
  const selected: SoundDeviceCandidate[] = [];
  const selectedSet = new Set<SoundDeviceCandidate>();

  const canAccept = (candidate: SoundDeviceCandidate): boolean => {
    const [aId, bId] = candidate.wordIds;
    if (
      (wordCounts.get(aId) ?? 0) >= SOUND_DEVICE_WORD_LIMIT_PER_TYPE ||
      (wordCounts.get(bId) ?? 0) >= SOUND_DEVICE_WORD_LIMIT_PER_TYPE
    ) {
      return false;
    }
    return getCandidateLines(candidate).every(
      (line) => (lineCounts.get(line) ?? 0) < lineLimit,
    );
  };

  const accept = (candidate: SoundDeviceCandidate): void => {
    const [aId, bId] = candidate.wordIds;
    const aCount = wordCounts.get(aId) ?? 0;
    const bCount = wordCounts.get(bId) ?? 0;
    for (const line of getCandidateLines(candidate)) {
      lineCounts.set(line, (lineCounts.get(line) ?? 0) + 1);
    }
    wordCounts.set(aId, aCount + 1);
    wordCounts.set(bId, bCount + 1);
    selected.push(candidate);
    selectedSet.add(candidate);
  };

  for (const candidate of sorted) {
    const [aId, bId] = candidate.wordIds;
    if (
      (wordCounts.get(aId) ?? 0) === 0 &&
      (wordCounts.get(bId) ?? 0) === 0 &&
      canAccept(candidate)
    ) {
      accept(candidate);
    }
  }

  for (const candidate of sorted) {
    if (selectedSet.has(candidate)) continue;
    if (canAccept(candidate)) accept(candidate);
  }

  return selected;
}

function buildSoundDevices(
  words: readonly AnalyzedWord[],
  logicalLines: readonly number[],
  includeAssonances: boolean,
  includeAlliterations: boolean,
): SoundDeviceGroup[] {
  const eligible: EligibleSoundWord[] = [];
  words.forEach((word, index) => {
    const scan = getSoundDeviceScan(word);
    if (!scan) return;
    eligible.push({
      word,
      index,
      lineIndex: logicalLines[index] ?? 0,
      scan,
      isFunction: isFunctionWord(word.raw),
    });
  });

  const assonanceCandidates: SoundDeviceCandidate[] = [];
  const alliterationCandidates: SoundDeviceCandidate[] = [];

  for (let left = 0; left < eligible.length; left += 1) {
    const a = eligible[left];
    for (let right = left + 1; right < eligible.length; right += 1) {
      const b = eligible[right];
      if (Math.abs(b.lineIndex - a.lineIndex) > SOUND_DEVICE_LINE_WINDOW) {
        continue;
      }
      if (includeAssonances) {
        const candidate = buildAssonanceCandidate(a, b);
        if (candidate) assonanceCandidates.push(candidate);
      }
      if (includeAlliterations) {
        const candidate = buildAlliterationCandidate(a, b);
        if (candidate) alliterationCandidates.push(candidate);
      }
    }
  }

  const selected = [
    ...(includeAssonances
      ? selectSoundDeviceCandidates(
          assonanceCandidates,
          ASSONANCE_GROUP_LIMIT_PER_LINE,
        )
      : []),
    ...(includeAlliterations
      ? selectSoundDeviceCandidates(
          alliterationCandidates,
          ALLITERATION_GROUP_LIMIT_PER_LINE,
        )
      : []),
  ];

  selected.sort(
    (a, b) =>
      a.aIndex - b.aIndex ||
      (a.type === b.type ? 0 : a.type === "assonance" ? -1 : 1) ||
      b.score - a.score ||
      a.bIndex - b.bIndex,
  );

  return selected.map((candidate, id) => ({
    id,
    type: candidate.type,
    lineIndex: Math.min(candidate.lineA, candidate.lineB),
    wordIds: candidate.wordIds,
    matchedPhonemes: candidate.matchedPhonemes,
    highlights: candidate.highlights,
  }));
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
  lookup: DictionaryLookup,
): WordSpan[] {
  if (findDictionaryEntry(lookup, span.raw)) return [span];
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
  options: AnalyzeOptions = {},
): TextAnalysis {
  const includeWeakRhymes = options.includeWeakRhymes === true;
  const showDevices =
    options.showSoundDevices === true ||
    options.includeSoundDevices === true;
  const includeAssonances = options.includeAssonances ?? showDevices;
  const includeAlliterations = options.includeAlliterations ?? showDevices;
  const lookup = getDictionaryLookup(entries);
  const estimatedPhonByWord = new Map<string, string>();
  for (const rawWord of options.estimatedWords ?? []) {
    const key = normalizeWord(rawWord);
    if (key.length === 0 || estimatedPhonByWord.has(key)) continue;
    const phon = estimatePhon(rawWord);
    if (phon.length > 0) estimatedPhonByWord.set(key, phon);
  }

  const words: AnalyzedWord[] = [];

  for (const span of extractWordSpans(text)) {
    for (const part of splitToken(span, lookup)) {
      const normalized = normalizeWord(part.raw);
      const entry = findDictionaryEntry(lookup, part.raw);
      const estimatedPhon = entry
        ? null
        : estimatedPhonByWord.get(normalized) ?? null;
      const phon = entry ? entry.phon : estimatedPhon;
      const phonSource: PhonSource | null = entry
        ? "dictionary"
        : estimatedPhon
          ? "estimated"
          : null;
      const known = entry !== null;
      words.push({
        id: `${part.start}-${part.end}`,
        start: part.start,
        end: part.end,
        raw: part.raw,
        normalized,
        known,
        phon,
        phonSource,
        rhymeKey: phon ? getRhymeKey(phon) : null,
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
  const wordPhysicalLines: number[] = new Array(words.length).fill(0);

  let lineIndex = 0;
  let totalSyllables = 0;
  let unknownCount = 0;
  for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
    const word = words[wordIndex];
    while (
      lineIndex + 1 < lineStarts.length &&
      lineStarts[lineIndex + 1] <= word.start
    ) {
      lineIndex += 1;
    }
    wordPhysicalLines[wordIndex] = lineIndex;
    if (word.syllables === null) {
      lines[lineIndex].unknownCount += 1;
      unknownCount += 1;
    } else {
      lines[lineIndex].syllables += word.syllables;
      totalSyllables += word.syllables;
    }
  }

  const physicalLinesWithWords = new Set(wordPhysicalLines);
  const logicalByPhysicalLine = new Map<number, number>();
  let logicalLineCount = 0;
  for (let physicalLine = 0; physicalLine < lines.length; physicalLine += 1) {
    if (!physicalLinesWithWords.has(physicalLine)) continue;
    logicalByPhysicalLine.set(physicalLine, logicalLineCount);
    logicalLineCount += 1;
  }
  const wordLogicalLines = wordPhysicalLines.map(
    (physicalLine) => logicalByPhysicalLine.get(physicalLine) ?? 0,
  );
  const useWordPositions = logicalLineCount <= 1;
  const wordPositions = words.map((_, wordIndex) =>
    useWordPositions ? wordIndex : wordLogicalLines[wordIndex],
  );

  const indicesByKey = new Map<string, number[]>();
  words.forEach((word, wordIndex) => {
    if (word.phonSource === null || word.rhymeKey === null) return;
    if (!includeWeakRhymes && isWeakRhymeKey(word.rhymeKey)) return;
    const indices = indicesByKey.get(word.rhymeKey);
    if (indices) {
      indices.push(wordIndex);
    } else {
      indicesByKey.set(word.rhymeKey, [wordIndex]);
    }
  });

  const localClusters: Array<{
    rhymeKey: string;
    indices: number[];
    firstIndex: number;
  }> = [];
  for (const [rhymeKey, indices] of indicesByKey) {
    const sorted = [...indices].sort(
      (a, b) => wordPositions[a] - wordPositions[b] || a - b,
    );
    let start = 0;
    while (start < sorted.length) {
      let end = start;
      while (
        end + 1 < sorted.length &&
        wordPositions[sorted[end + 1]] - wordPositions[sorted[start]] <=
          LOCAL_RHYME_LINE_WINDOW
      ) {
        end += 1;
      }
      const clusterIndices = sorted.slice(start, end + 1);
      if (clusterIndices.length >= 2) {
        localClusters.push({
          rhymeKey,
          indices: clusterIndices,
          firstIndex: Math.min(...clusterIndices),
        });
      }
      start = end + 1;
    }
  }
  localClusters.sort((a, b) => a.firstIndex - b.firstIndex);

  const groups: RhymeGroup[] = [];
  for (const cluster of localClusters) {
    const groupId = groups.length;
    const colorIndex = groupId % RHYME_COLOR_COUNT;
    const wordIds: string[] = [];
    for (const wordIndex of cluster.indices) {
      const word = words[wordIndex];
      const highlightStart = word.start + getRhymeSurfaceStart(word.raw);
      words[wordIndex] = {
        ...word,
        groupId,
        colorIndex,
        highlightStart,
        highlightEnd: word.end,
      };
      wordIds.push(word.id);
    }
    groups.push({
      id: groupId,
      rhymeKey: cluster.rhymeKey,
      colorIndex,
      wordIds,
    });
  }

  const soundDevices =
    includeAssonances || includeAlliterations
      ? buildSoundDevices(
          words,
          wordLogicalLines,
          includeAssonances,
          includeAlliterations,
        )
      : [];
  const assonances = soundDevices.filter(
    (group) => group.type === "assonance",
  );
  const alliterations = soundDevices.filter(
    (group) => group.type === "alliteration",
  );

  return {
    text,
    words,
    lines,
    groups,
    soundDevices,
    assonances,
    alliterations,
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
      prefixKnown: false,
    };
  }

  const lookup = getDictionaryLookup(entries);
  const targetEntry = findDictionaryEntry(lookup, target);
  const prefixEntry =
    normalizedPrefix.length > 0
      ? findDictionaryEntry(lookup, prefix)
      : null;
  const searchTarget = targetEntry ? targetEntry.word : normalizedTarget;
  const searchPageSize = normalizedPrefix.length > 0 ? entries.length : RHYME_SUGGESTION_LIMIT;
  const search = targetEntry
    ? searchRhymes(entries, searchTarget, {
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
        (!targetEntry || entry.word !== targetEntry.word) &&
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
    prefixKnown: prefixEntry !== null,
  };
}
