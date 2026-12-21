import { buildBlitzPool } from "./blitz-filters";
import {
  isValidBlitzMinRichness,
  type BlitzLevelNumber,
} from "./blitz-session";
import { loadDictionary } from "./dictionary";
import { pickRandom } from "./freestyle";
import { normalizeWord } from "./normalize";
import { getPhonemeClass, tokenizePhonemes } from "./phonetics";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const BLITZ_MAX_INPUT_LENGTH = 64;
export const BLITZ_MIN_VALID_ANSWERS = 2;

const BLITZ_WORD_PATTERN = /^[a-zà-öø-ÿœæ'-]+$/;

export interface BlitzTarget {
  word: string;
  phon: string;
  rhymeKey: string;
  syllables: number;
}

export interface BlitzValidation {
  exists: boolean;
  sameRhyme: boolean;
  richness: number;
}

export interface BlitzDrawExclusions {
  usedTargetWords?: readonly string[];
  usedRhymeKeys?: readonly string[];
}

interface RhymeAnalysis {
  rhymeKey: string | null;
  rhymeBlock: readonly string[];
  support: readonly string[];
}

function analyzeRhyme(phon: string): RhymeAnalysis {
  const phonemes = tokenizePhonemes(phon);
  let tonicIndex: number | null = null;
  for (let index = phonemes.length - 1; index >= 0; index -= 1) {
    if (
      getPhonemeClass(phonemes[index]) === "vowel" &&
      phonemes[index] !== "°"
    ) {
      tonicIndex = index;
      break;
    }
  }

  const finalSchwa =
    phonemes.length > 0 && phonemes[phonemes.length - 1] === "°";
  let rhymeBlock: string[] = [];
  let rhymeKey: string | null = null;
  if (tonicIndex !== null) {
    rhymeBlock = phonemes.slice(tonicIndex);
    rhymeKey = rhymeBlock.join("");
  } else if (finalSchwa) {
    rhymeBlock = ["°"];
    rhymeKey = "°";
  }

  const support: string[] = [];
  if (tonicIndex !== null) {
    for (let index = tonicIndex - 1; index >= 0; index -= 1) {
      if (getPhonemeClass(phonemes[index]) !== "consonant") break;
      support.push(phonemes[index]);
    }
  }

  return { rhymeKey, rhymeBlock, support };
}

function commonPrefixLength(
  first: readonly string[],
  second: readonly string[],
): number {
  let length = 0;
  while (
    length < first.length &&
    length < second.length &&
    first[length] === second[length]
  ) {
    length += 1;
  }
  return length;
}

export function getBlitzRhymeRichness(
  targetPhon: string,
  answerPhon: string,
): number {
  const target = analyzeRhyme(targetPhon);
  const answer = analyzeRhyme(answerPhon);
  if (
    target.rhymeKey === null ||
    answer.rhymeKey === null ||
    target.rhymeKey !== answer.rhymeKey
  ) {
    return 0;
  }
  return (
    commonPrefixLength(target.rhymeBlock, answer.rhymeBlock) +
    commonPrefixLength(target.support, answer.support)
  );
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

function addEntryToMap(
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

interface BlitzLookup {
  exact: Map<string, DictionaryEntry[]>;
  folded: Map<string, DictionaryEntry[]>;
  accentless: Map<string, DictionaryEntry[]>;
}

function buildLookup(entries: readonly DictionaryEntry[]): BlitzLookup {
  const exact = new Map<string, DictionaryEntry[]>();
  const folded = new Map<string, DictionaryEntry[]>();
  const accentless = new Map<string, DictionaryEntry[]>();
  for (const entry of entries) {
    const normalized = normalizeWord(entry.word);
    addEntryToMap(exact, normalized, entry);
    const foldedKey = foldLigatures(normalized);
    addEntryToMap(folded, foldedKey, entry);
    addEntryToMap(accentless, stripDiacritics(foldedKey), entry);
  }
  return { exact, folded, accentless };
}

function findBlitzEntry(
  lookup: BlitzLookup,
  word: string,
): DictionaryEntry | null {
  const normalized = normalizeWord(word);
  const exact = lookup.exact.get(normalized);
  if (exact && exact.length > 0) return chooseBestEntry(exact);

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

interface BlitzRhymeGroup {
  blockLength: number;
  prefixes: ReadonlyMap<string, ReadonlySet<string>>;
}

interface IndexedTarget {
  target: BlitzTarget;
  support: string;
  group: BlitzRhymeGroup;
}

interface BlitzIndex {
  lookup: BlitzLookup;
  rhymeGroups: ReadonlyMap<string, BlitzRhymeGroup>;
  targetsByRichness: Record<BlitzLevelNumber, readonly IndexedTarget[]>;
}

function addWordToPrefixMap(
  prefixes: Map<string, Set<string>>,
  prefix: string,
  wordKey: string,
): void {
  const words = prefixes.get(prefix);
  if (words) {
    words.add(wordKey);
  } else {
    prefixes.set(prefix, new Set([wordKey]));
  }
}

function buildRhymeGroups(
  lookup: BlitzLookup,
): ReadonlyMap<string, BlitzRhymeGroup> {
  const rawGroups = new Map<string, Map<string, Set<string>>>();
  for (const entries of lookup.exact.values()) {
    const entry = chooseBestEntry(entries);
    const analysis = analyzeRhyme(entry.phon);
    if (analysis.rhymeKey === null) continue;
    let prefixes = rawGroups.get(analysis.rhymeKey);
    if (!prefixes) {
      prefixes = new Map<string, Set<string>>();
      rawGroups.set(analysis.rhymeKey, prefixes);
    }
    const wordKey = normalizeWord(entry.word);
    const support = analysis.support.join("");
    addWordToPrefixMap(prefixes, "", wordKey);
    for (let length = 1; length <= support.length; length += 1) {
      addWordToPrefixMap(prefixes, support.slice(0, length), wordKey);
    }
  }

  const groups = new Map<string, BlitzRhymeGroup>();
  for (const [rhymeKey, prefixes] of rawGroups) {
    groups.set(rhymeKey, {
      blockLength: tokenizePhonemes(rhymeKey).length,
      prefixes,
    });
  }
  return groups;
}

function getRequiredSupportPrefix(
  group: BlitzRhymeGroup,
  support: string,
  minRichness: BlitzLevelNumber,
): string | null {
  const requiredLength = minRichness - group.blockLength;
  if (requiredLength <= 0) return "";
  if (requiredLength > support.length) return null;
  return support.slice(0, requiredLength);
}

function getBaseAnswerCount(
  group: BlitzRhymeGroup,
  prefix: string,
  targetWordKey: string,
): number {
  const words = group.prefixes.get(prefix);
  if (!words) return 0;
  return words.size - (words.has(targetWordKey) ? 1 : 0);
}

function hasMinimumAnswers(
  group: BlitzRhymeGroup,
  support: string,
  targetWordKey: string,
  minRichness: BlitzLevelNumber,
): boolean {
  const prefix = getRequiredSupportPrefix(group, support, minRichness);
  if (prefix === null) return false;
  return (
    getBaseAnswerCount(group, prefix, targetWordKey) >=
    BLITZ_MIN_VALID_ANSWERS
  );
}

function buildIndex(
  targetEntries: readonly DictionaryEntry[],
  answerEntries: readonly DictionaryEntry[],
): BlitzIndex {
  const lookup = buildLookup(answerEntries);
  const targetsByWord = new Map<
    string,
    Pick<IndexedTarget, "target" | "support">
  >();
  for (const entry of targetEntries) {
    const wordKey = normalizeWord(entry.word);
    if (targetsByWord.has(wordKey)) continue;
    const selected = findBlitzEntry(lookup, entry.word);
    if (
      !selected ||
      normalizeWord(selected.word) !== wordKey ||
      selected.phon !== entry.phon
    ) {
      continue;
    }
    const rhymeKey = getRhymeKey(selected.phon);
    if (!rhymeKey) continue;
    targetsByWord.set(wordKey, {
      target: {
        word: selected.word,
        phon: selected.phon,
        rhymeKey,
        syllables: selected.syllables,
      },
      support: analyzeRhyme(selected.phon).support.join(""),
    });
  }

  const rhymeGroups = buildRhymeGroups(lookup);
  const targetsByRichness: Record<BlitzLevelNumber, IndexedTarget[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
  };
  for (const [wordKey, indexed] of targetsByWord) {
    const group = rhymeGroups.get(indexed.target.rhymeKey);
    if (!group) continue;
    const indexedTarget: IndexedTarget = {
      ...indexed,
      group,
    };
    for (const minRichness of [1, 2, 3, 4] as const) {
      if (
        hasMinimumAnswers(
          group,
          indexed.support,
          wordKey,
          minRichness,
        )
      ) {
        targetsByRichness[minRichness].push(indexedTarget);
      }
    }
  }
  return { lookup, rhymeGroups, targetsByRichness };
}

const indexCache = new WeakMap<readonly DictionaryEntry[], BlitzIndex>();

function getBlitzIndex(entries: readonly DictionaryEntry[]): BlitzIndex {
  const cached = indexCache.get(entries);
  if (cached) return cached;
  const index = buildIndex(buildBlitzPool(entries), entries);
  indexCache.set(entries, index);
  return index;
}

let dictionaryIndexPromise: Promise<BlitzIndex> | null = null;

function startDictionaryIndex(): Promise<BlitzIndex> {
  const promise = loadDictionary()
    .then(({ entries }) => buildIndex(buildBlitzPool(entries), entries))
    .catch((error: unknown) => {
      dictionaryIndexPromise = null;
      throw error;
    });
  void promise.catch(() => undefined);
  return promise;
}

dictionaryIndexPromise = startDictionaryIndex();

function getBlitzDictionaryIndex(): Promise<BlitzIndex> {
  if (!dictionaryIndexPromise) {
    dictionaryIndexPromise = startDictionaryIndex();
  }
  return dictionaryIndexPromise;
}

function normalizeUsedWords(words: readonly string[] | undefined): Set<string> {
  const used = new Set<string>();
  for (const word of words ?? []) {
    used.add(normalizeWord(word));
  }
  return used;
}

function normalizeUsedKeys(keys: readonly string[] | undefined): Set<string> {
  const used = new Set<string>();
  for (const key of keys ?? []) {
    if (key.length > 0) used.add(key);
  }
  return used;
}

interface ResolvedUsedWords {
  wordKeys: Set<string>;
  prefixCounts: Map<BlitzRhymeGroup, Map<string, number>>;
}

function incrementPrefixCount(
  counts: Map<string, number>,
  prefix: string,
): void {
  counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
}

function resolveUsedWords(
  index: BlitzIndex,
  words: readonly string[] | undefined,
): ResolvedUsedWords {
  const wordKeys = normalizeUsedWords(words);
  const prefixCounts = new Map<BlitzRhymeGroup, Map<string, number>>();
  const seenAnswerKeys = new Set<string>();
  for (const word of [...wordKeys]) {
    const selected = findBlitzEntry(index.lookup, word);
    if (!selected) continue;
    const answerKey = normalizeWord(selected.word);
    wordKeys.add(answerKey);
    if (seenAnswerKeys.has(answerKey)) continue;
    seenAnswerKeys.add(answerKey);
    const analysis = analyzeRhyme(selected.phon);
    if (analysis.rhymeKey === null) continue;
    const group = index.rhymeGroups.get(analysis.rhymeKey);
    if (!group) continue;
    let counts = prefixCounts.get(group);
    if (!counts) {
      counts = new Map<string, number>();
      prefixCounts.set(group, counts);
    }
    const support = analysis.support.join("");
    if (group.prefixes.has("")) incrementPrefixCount(counts, "");
    for (let length = 1; length <= support.length; length += 1) {
      const prefix = support.slice(0, length);
      if (group.prefixes.has(prefix)) incrementPrefixCount(counts, prefix);
    }
  }
  return { wordKeys, prefixCounts };
}

function getAvailableAnswerCount(
  indexed: IndexedTarget,
  prefix: string,
  prefixCounts: ReadonlyMap<BlitzRhymeGroup, ReadonlyMap<string, number>>,
): number {
  const words = indexed.group.prefixes.get(prefix);
  if (!words) return 0;
  const targetWordKey = normalizeWord(indexed.target.word);
  const targetCount = words.has(targetWordKey) ? 1 : 0;
  const usedCount = prefixCounts.get(indexed.group)?.get(prefix) ?? 0;
  return words.size - targetCount - usedCount;
}

function drawFromIndex(
  index: BlitzIndex,
  minRichness: BlitzLevelNumber,
  rng: () => number,
  exclusions: BlitzDrawExclusions,
): BlitzTarget | null {
  const pool = index.targetsByRichness[minRichness];
  if (pool.length === 0) return null;
  const used = resolveUsedWords(index, exclusions.usedTargetWords);
  const usedKeys = normalizeUsedKeys(exclusions.usedRhymeKeys);

  const candidates = pool.filter((indexed) => {
    const targetWordKey = normalizeWord(indexed.target.word);
    if (used.wordKeys.has(targetWordKey)) return false;
    if (usedKeys.has(indexed.target.rhymeKey)) return false;
    const prefix = getRequiredSupportPrefix(
      indexed.group,
      indexed.support,
      minRichness,
    );
    if (prefix === null) return false;
    return (
      getAvailableAnswerCount(indexed, prefix, used.prefixCounts) >=
      BLITZ_MIN_VALID_ANSWERS
    );
  });
  if (candidates.length === 0) return null;
  return { ...pickRandom(candidates, rng).target };
}

export function getBlitzTargetPool(
  entries: readonly DictionaryEntry[],
  minRichness: BlitzLevelNumber,
): readonly BlitzTarget[] {
  if (!isValidBlitzMinRichness(minRichness)) return [];
  return getBlitzIndex(entries).targetsByRichness[minRichness].map(
    (indexed) => indexed.target,
  );
}

export function drawBlitzTarget(
  entries: readonly DictionaryEntry[],
  minRichness: BlitzLevelNumber = 1,
  rng: () => number = Math.random,
  exclusions: BlitzDrawExclusions = {},
): BlitzTarget | null {
  if (!isValidBlitzMinRichness(minRichness)) return null;
  return drawFromIndex(getBlitzIndex(entries), minRichness, rng, exclusions);
}

export async function drawBlitzDictionaryTarget(
  minRichness: BlitzLevelNumber = 1,
  rng: () => number = Math.random,
  exclusions: BlitzDrawExclusions = {},
): Promise<BlitzTarget | null> {
  if (!isValidBlitzMinRichness(minRichness)) return null;
  return drawFromIndex(
    await getBlitzDictionaryIndex(),
    minRichness,
    rng,
    exclusions,
  );
}

export function findBlitzWord(
  entries: readonly DictionaryEntry[],
  word: string,
): DictionaryEntry | null {
  return findBlitzEntry(getBlitzIndex(entries).lookup, word);
}

export async function findBlitzDictionaryWord(
  word: string,
): Promise<DictionaryEntry | null> {
  const index = await getBlitzDictionaryIndex();
  return findBlitzEntry(index.lookup, word);
}

function validateWithLookup(
  lookup: BlitzLookup,
  target: string,
  answer: string,
): BlitzValidation {
  const answerEntry = findBlitzEntry(lookup, answer);
  if (!answerEntry) {
    return { exists: false, sameRhyme: false, richness: 0 };
  }
  const targetEntry = findBlitzEntry(lookup, target);
  if (!targetEntry) {
    return { exists: true, sameRhyme: false, richness: 0 };
  }
  const targetKey = getRhymeKey(targetEntry.phon);
  const answerKey = getRhymeKey(answerEntry.phon);
  if (!targetKey || !answerKey || targetKey !== answerKey) {
    return { exists: true, sameRhyme: false, richness: 0 };
  }
  return {
    exists: true,
    sameRhyme: true,
    richness: getBlitzRhymeRichness(targetEntry.phon, answerEntry.phon),
  };
}

export function validateBlitzAnswer(
  entries: readonly DictionaryEntry[],
  target: string,
  answer: string,
): BlitzValidation {
  return validateWithLookup(getBlitzIndex(entries).lookup, target, answer);
}

export async function validateBlitzDictionaryAnswer(
  target: string,
  answer: string,
): Promise<BlitzValidation> {
  const index = await getBlitzDictionaryIndex();
  return validateWithLookup(index.lookup, target, answer);
}

export function parseBlitzWordInput(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = normalizeWord(value).replace(/[’‘]/g, "'");
  if (
    normalized.length === 0 ||
    normalized.length > BLITZ_MAX_INPUT_LENGTH
  ) {
    return null;
  }
  if (!BLITZ_WORD_PATTERN.test(normalized)) return null;
  if (!/[a-zà-öø-ÿœæ]/.test(normalized)) return null;
  return normalized;
}
