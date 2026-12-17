import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import { getRhymeKey, searchRhymes } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const RHYME_COLOR_COUNT = 10;
export const RHYME_SUGGESTION_LIMIT = 12;
export const PREFIX_SUGGESTION_LIMIT = 10;
export const LOCAL_RHYME_LINE_WINDOW = 4;
export const SOUND_DEVICE_GROUP_LIMIT_PER_LINE = 2;
export const ASSONANCE_GROUP_LIMIT_PER_LINE = SOUND_DEVICE_GROUP_LIMIT_PER_LINE;
export const ALLITERATION_GROUP_LIMIT_PER_LINE = 3;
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

export interface SoundDeviceGroup {
  id: number;
  type: SoundDeviceType;
  lineIndex: number;
  wordIds: string[];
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

function normalizeForG2P(word: string): string {
  return foldLigatures(normalizeWord(word))
    .replace(/ç/g, "s")
    .replace(/é/g, "E")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zE]/g, "");
}

function isG2PVowelLetter(character: string | undefined): boolean {
  return character !== undefined && G2P_VOWEL_LETTERS.has(character);
}

function scanG2P(letters: string, virtualNextVowel = false): string {
  let result = "";
  const length = letters.length;

  function nasalBlocked(index: number, width: number, nasalLetter: string): boolean {
    const next = letters[index + width];
    if (next === undefined) return false;
    return isG2PVowelLetter(next) || next === nasalLetter;
  }

  for (let index = 0; index < length; ) {
    const character = letters[index];
    const rest = letters.slice(index);

    if (rest.startsWith("oeil")) {
      result += "9j";
      index += 4;
      continue;
    }
    if (rest.startsWith("oeu")) {
      result += "2";
      index += 3;
      continue;
    }
    if (rest.startsWith("eau")) {
      result += "o";
      index += 3;
      continue;
    }
    if (rest.startsWith("oin")) {
      result += "w1";
      index += 3;
      continue;
    }
    if (
      (rest.startsWith("ain") || rest.startsWith("ein")) &&
      !nasalBlocked(index, 3, "n")
    ) {
      result += "1";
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
      result += "@";
      index += 2;
      continue;
    }
    if (
      (rest.startsWith("on") || rest.startsWith("om")) &&
      !nasalBlocked(index, 2, rest[1])
    ) {
      result += "§";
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
      result += "1";
      index += 2;
      continue;
    }
    if (rest.startsWith("ien")) {
      result += "j1";
      index += 3;
      continue;
    }
    if (rest.startsWith("ch")) {
      result += "S";
      index += 2;
      continue;
    }
    if (rest.startsWith("ph")) {
      result += "f";
      index += 2;
      continue;
    }
    if (rest.startsWith("th")) {
      result += "t";
      index += 2;
      continue;
    }
    if (rest.startsWith("gn")) {
      result += "N";
      index += 2;
      continue;
    }
    if (rest.startsWith("qu")) {
      result += "k";
      index += 2;
      continue;
    }
    if (
      rest.startsWith("gu") &&
      isG2PVowelLetter(letters[index + 2])
    ) {
      result += "g";
      index += 2;
      continue;
    }
    if (rest.startsWith("ill")) {
      const previous = letters[index - 1];
      result +=
        previous !== undefined && !isG2PVowelLetter(previous) ? "ij" : "j";
      index += 3;
      continue;
    }
    if (rest.startsWith("tion")) {
      result += "sj§";
      index += 4;
      continue;
    }
    if (rest.startsWith("ou")) {
      result += "u";
      index += 2;
      continue;
    }
    if (rest.startsWith("oi")) {
      result += "wa";
      index += 2;
      continue;
    }
    if (rest.startsWith("au")) {
      result += "o";
      index += 2;
      continue;
    }
    if (rest.startsWith("eu") || rest.startsWith("oe")) {
      result += "2";
      index += 2;
      continue;
    }
    if (rest.startsWith("ai") || rest.startsWith("ei")) {
      result += "E";
      index += 2;
      continue;
    }
    if (rest.startsWith("ui")) {
      result += "8i";
      index += 2;
      continue;
    }

    if (character === "E") {
      result += "e";
      index += 1;
      continue;
    }

    if (isG2PVowelLetter(character)) {
      if (character === "e" && index === length - 1) {
        if (length <= 2) {
          result += "°";
        } else if (!virtualNextVowel && length <= 3 && !/[aeiouy]/i.test(letters.slice(0, -1))) {
          result += "°";
        }
        index += 1;
        continue;
      }
      if (character === "a") result += "a";
      else if (character === "e") result += "e";
      else if (character === "i" || character === "y") result += "i";
      else if (character === "o") result += "o";
      else if (character === "u") result += "y";
      index += 1;
      continue;
    }

    const nextCharacter = letters[index + 1];
    const isDouble =
      nextCharacter === character && character !== "c" && character !== "g";
    const step = isDouble ? 2 : 1;
    const effectiveNext = isDouble ? letters[index + 2] : nextCharacter;

    if (character === "c") {
      result +=
        effectiveNext === "e" ||
        effectiveNext === "i" ||
        effectiveNext === "y" ||
        (index === length - 1 && virtualNextVowel)
          ? "s"
          : "k";
    } else if (character === "g") {
      result +=
        effectiveNext === "e" ||
        effectiveNext === "i" ||
        effectiveNext === "y" ||
        (index === length - 1 && virtualNextVowel)
          ? "Z"
          : "g";
    } else if (character === "b") result += "b";
    else if (character === "d") result += "d";
    else if (character === "f") result += "f";
    else if (character === "h") result += "";
    else if (character === "j") result += "Z";
    else if (character === "k") result += "k";
    else if (character === "l") result += "l";
    else if (character === "m") result += "m";
    else if (character === "n") result += "n";
    else if (character === "p") result += "p";
    else if (character === "q") result += "k";
    else if (character === "r") result += "R";
    else if (character === "s") {
      const previous = letters[index - 1];
      const betweenVowels =
        isG2PVowelLetter(previous) &&
        (isG2PVowelLetter(effectiveNext) ||
          (index === length - 1 && virtualNextVowel));
      result += !isDouble && betweenVowels ? "z" : "s";
    } else if (character === "t") result += "t";
    else if (character === "v") result += "v";
    else if (character === "w") result += "w";
    else if (character === "x") result += "ks";
    else if (character === "z") result += "z";
    index += step;
  }

  if (
    result.length > 0 &&
    !Array.from(result).some((phoneme) => G2P_VOWEL_PHONEMES.has(phoneme)) &&
    letters.endsWith("e")
  ) {
    result += "°";
  }
  return result;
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

function getVowelPhonemes(phon: string): string[] {
  return tokenizePhonemes(phon).filter(
    (phoneme) => getPhonemeClass(phoneme) === "vowel",
  );
}

function getConsonantPhonemes(phon: string): string[] {
  return tokenizePhonemes(phon).filter(
    (phoneme) => getPhonemeClass(phoneme) === "consonant",
  );
}

function longestCommonSubsequenceLength(a: readonly string[], b: readonly string[]): number {
  const previous = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = previous[j];
      if (a[i - 1] === b[j - 1]) {
        previous[j] = diagonal + 1;
      } else {
        previous[j] = Math.max(previous[j], previous[j - 1]);
      }
      diagonal = saved;
    }
  }
  return previous[b.length];
}

function isFunctionWord(word: string): boolean {
  const key = stripDiacritics(foldLigatures(normalizeWord(word)));
  return FUNCTION_WORDS.has(key);
}

function hasUsableSoundPhon(word: AnalyzedWord): boolean {
  return (
    word.phon !== null &&
    (word.phonSource === "dictionary" || word.phonSource === "estimated")
  );
}

function buildSoundDevices(
  words: readonly AnalyzedWord[],
  logicalLines: readonly number[],
  includeAssonances: boolean,
  includeAlliterations: boolean,
): SoundDeviceGroup[] {
  const devices: SoundDeviceGroup[] = [];
  const countsByTypeAndLine = new Map<string, number>();
  const eligible = words.map((word, index) => {
    const usable = hasUsableSoundPhon(word);
    const vowels = usable && word.phon ? getVowelPhonemes(word.phon) : [];
    const consonants =
      usable && word.phon ? getConsonantPhonemes(word.phon) : [];
    return {
      word,
      index,
      lineIndex: logicalLines[index] ?? 0,
      assonanceVowels: vowels.filter((phoneme) => phoneme !== "°"),
      attackConsonants: consonants.slice(0, 2),
    };
  });

  for (let left = 0; left < eligible.length; left += 1) {
    const a = eligible[left];
    if (
      !hasUsableSoundPhon(a.word) ||
      a.word.rhymeKey === null ||
      isFunctionWord(a.word.raw)
    ) {
      continue;
    }

    for (let right = left + 1; right < eligible.length; right += 1) {
      const b = eligible[right];
      if (
        !hasUsableSoundPhon(b.word) ||
        b.word.rhymeKey === null ||
        isFunctionWord(b.word.raw)
      ) {
        continue;
      }
      if (Math.abs(b.lineIndex - a.lineIndex) > SOUND_DEVICE_LINE_WINDOW) {
        continue;
      }
      if (a.word.rhymeKey === b.word.rhymeKey) continue;
      if (
        a.word.groupId !== null &&
        b.word.groupId !== null &&
        a.word.groupId === b.word.groupId
      ) {
        continue;
      }

      const anchorLine = Math.min(a.lineIndex, b.lineIndex);
      const wordIds = [a.word.id, b.word.id];

      if (
        includeAssonances &&
        longestCommonSubsequenceLength(
          a.assonanceVowels,
          b.assonanceVowels,
        ) >= 1
      ) {
        const countKey = `assonance:${anchorLine}`;
        const count = countsByTypeAndLine.get(countKey) ?? 0;
        if (count < ASSONANCE_GROUP_LIMIT_PER_LINE) {
          const group: SoundDeviceGroup = {
            id: devices.length,
            type: "assonance",
            lineIndex: anchorLine,
            wordIds,
          };
          devices.push(group);
          countsByTypeAndLine.set(countKey, count + 1);
        }
      }

      if (
        includeAlliterations &&
        a.attackConsonants.some(
          (consonant, index) =>
            consonant !== undefined &&
            consonant === b.attackConsonants[index],
        )
      ) {
        const countKey = `alliteration:${anchorLine}`;
        const count = countsByTypeAndLine.get(countKey) ?? 0;
        if (count < ALLITERATION_GROUP_LIMIT_PER_LINE) {
          const group: SoundDeviceGroup = {
            id: devices.length,
            type: "alliteration",
            lineIndex: anchorLine,
            wordIds,
          };
          devices.push(group);
          countsByTypeAndLine.set(countKey, count + 1);
        }
      }
    }
  }

  return devices;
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
