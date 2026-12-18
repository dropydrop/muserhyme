import { isFunctionWord } from "./analyzer";
import { normalizeWord } from "./normalize";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const FREESTYLE_MIN_FREQUENCY = 5;
export const FREESTYLE_MIN_SYLLABLES = 1;
export const FREESTYLE_MAX_SYLLABLES = 4;
export const FREESTYLE_MAX_WORD_LENGTH = 12;

const EXTRA_FUNCTION_WORDS = new Set([
  "vers",
  "parmi",
  "selon",
  "malgré",
  "sauf",
  "hors",
  "dès",
  "depuis",
  "pendant",
  "durant",
  "avant",
  "après",
  "devant",
  "derrière",
  "contre",
  "jusque",
  "lorsque",
  "puisque",
  "quoique",
  "parce",
  "afin",
  "or",
  "car",
  "donc",
  "quand",
  "où",
  "dont",
  "comment",
  "pourquoi",
  "combien",
  "celui",
  "celle",
  "ceux",
  "celles",
  "ceci",
  "cela",
  "ça",
  "chacun",
  "chacune",
  "chaque",
  "quelque",
  "quelques",
  "aucun",
  "aucune",
  "plusieurs",
  "autre",
  "autres",
  "tel",
  "telle",
  "tels",
  "telles",
  "très",
  "trop",
  "moins",
  "ici",
  "là",
  "alors",
  "ainsi",
  "puis",
  "ensuite",
  "enfin",
  "c'est",
  "c'était",
  "c'étaient",
  "c'en",
  "c'y",
  "j'ai",
  "j'avais",
  "j'aurai",
  "j'aurais",
  "j'étais",
  "j'eus",
  "j'eusse",
  "j'suis",
  "j'serai",
  "j'serais",
  "j'te",
  "j'me",
  "j'le",
  "j'la",
  "j'les",
  "j'lui",
  "j'leur",
  "j'y",
  "j'en",
  "j'vous",
  "j'nous",
  "t'es",
  "t'as",
  "t'a",
  "t'avais",
  "t'auras",
  "t'aurais",
  "t'étais",
  "t'en",
  "t'y",
  "t'le",
  "t'la",
  "t'les",
  "t'lui",
  "t'leur",
  "m'a",
  "m'as",
  "m'ont",
  "m'avait",
  "m'avaient",
  "m'aura",
  "m'aurais",
  "m'était",
  "m'étaient",
  "m'en",
  "m'y",
  "m'le",
  "m'la",
  "m'les",
  "m'lui",
  "m'leur",
  "s'est",
  "s'était",
  "s'étaient",
  "s'il",
  "s'elle",
  "s'ils",
  "s'elles",
  "s'en",
  "s'y",
  "s'le",
  "s'la",
  "s'les",
  "n'est",
  "n'était",
  "n'étaient",
  "n'a",
  "n'as",
  "n'ont",
  "n'avait",
  "n'avaient",
  "n'aura",
  "n'aurais",
  "n'y",
  "n'en",
  "qu'il",
  "qu'elle",
  "qu'on",
  "qu'ils",
  "qu'elles",
  "qu'en",
  "qu'y",
  "qu'à",
  "qu'au",
  "qu'aux",
  "qu'un",
  "qu'une",
  "qu'avec",
  "qu'de",
  "qu'du",
  "qu'des",
  "qu'ce",
  "qu'cette",
  "qu'ces",
  "qu'lui",
  "qu'leur",
  "qu'le",
  "qu'la",
  "qu'les",
  "d'un",
  "d'une",
  "d'des",
  "d'la",
  "d'le",
  "d'les",
  "d'au",
  "d'aux",
  "d'y",
  "d'en",
  "d'ici",
  "d'ailleurs",
  "d'avec",
  "d'entre",
  "d'après",
  "d'avant",
  "d'à",
  "d'ce",
  "d'cette",
  "d'ces",
  "d'lui",
  "d'leur",
  "l'on",
  "l'a",
  "l'as",
  "l'ai",
  "l'ont",
  "l'est",
  "l'était",
  "l'étaient",
  "l'avait",
  "l'avaient",
  "l'aura",
  "l'auront",
  "l'aurait",
  "l'y",
  "l'en",
  "l'eût",
  "l'eu",
  "l'eue",
  "l'eus",
  "l'eut",
  "l'être",
  "l'avoir",
  "l'le",
  "l'la",
  "l'les",
  "jusqu'à",
  "jusqu'au",
  "jusqu'aux",
  "jusqu'ici",
  "lorsqu'il",
  "lorsqu'elle",
  "lorsqu'on",
  "lorsqu'ils",
  "lorsqu'elles",
  "lorsqu'en",
  "puisqu'il",
  "puisqu'elle",
  "puisqu'on",
  "puisqu'ils",
  "puisqu'elles",
  "quoiqu'il",
  "quoiqu'elle",
  "quoiqu'on",
  "quoiqu'ils",
  "quoiqu'elles",
  "quelqu'un",
  "quelqu'une",
]);

export type FreestyleContext = "first" | "second";

export interface FreestyleWord {
  word: string;
  phon: string;
  rhymeKey: string;
}

export interface FreestyleDraw {
  context: FreestyleContext;
  word: FreestyleWord;
  rhymesWith: string | null;
  rhymes: boolean | null;
  fallback: boolean;
}

export type FreestyleDrawRequest =
  | { context: "first" }
  | { context: "second"; firstWord: string };

function normalizeKey(word: string): string {
  return normalizeWord(word).replace(/[’‘]/g, "'");
}

export function isFreestyleFunctionWord(word: string): boolean {
  const key = normalizeKey(word);
  return isFunctionWord(key) || EXTRA_FUNCTION_WORDS.has(key);
}

function toFreestyleWord(entry: DictionaryEntry): FreestyleWord | null {
  if (entry.frequency < FREESTYLE_MIN_FREQUENCY) return null;
  if (
    entry.syllables < FREESTYLE_MIN_SYLLABLES ||
    entry.syllables > FREESTYLE_MAX_SYLLABLES
  ) {
    return null;
  }
  if (entry.word.length === 0 || entry.word.length > FREESTYLE_MAX_WORD_LENGTH) {
    return null;
  }
  if (isFreestyleFunctionWord(entry.word)) return null;
  if (entry.phon.trim().length === 0) return null;
  const rhymeKey = getRhymeKey(entry.phon);
  if (!rhymeKey) return null;
  return { word: entry.word, phon: entry.phon, rhymeKey };
}

const candidateCache = new WeakMap<
  readonly DictionaryEntry[],
  readonly FreestyleWord[]
>();

export function getFreestyleCandidates(
  entries: readonly DictionaryEntry[],
): readonly FreestyleWord[] {
  const cached = candidateCache.get(entries);
  if (cached) return cached;
  const candidates: FreestyleWord[] = [];
  for (const entry of entries) {
    const candidate = toFreestyleWord(entry);
    if (candidate) candidates.push(candidate);
  }
  candidateCache.set(entries, candidates);
  return candidates;
}

function sameWord(a: string, b: string): boolean {
  return normalizeKey(a) === normalizeKey(b);
}

export function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const raw = rng();
  const safe = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0;
  return items[Math.floor(safe * items.length)];
}

export function drawFreestyleFirst(
  entries: readonly DictionaryEntry[],
  rng: () => number = Math.random,
): FreestyleDraw | null {
  const candidates = getFreestyleCandidates(entries);
  if (candidates.length === 0) return null;
  return {
    context: "first",
    word: pickRandom(candidates, rng),
    rhymesWith: null,
    rhymes: null,
    fallback: false,
  };
}

export function drawFreestyleSecond(
  entries: readonly DictionaryEntry[],
  firstWord: string,
  rng: () => number = Math.random,
): FreestyleDraw | null {
  const candidates = getFreestyleCandidates(entries);
  if (candidates.length === 0) return null;
  const first = candidates.find((candidate) =>
    sameWord(candidate.word, firstWord),
  );
  if (!first) return null;

  const family = candidates.filter(
    (candidate) =>
      candidate.rhymeKey === first.rhymeKey &&
      !sameWord(candidate.word, first.word),
  );
  if (family.length > 0) {
    return {
      context: "second",
      word: pickRandom(family, rng),
      rhymesWith: first.word,
      rhymes: true,
      fallback: false,
    };
  }

  const independent = candidates.filter(
    (candidate) => !sameWord(candidate.word, first.word),
  );
  const pool = independent.length > 0 ? independent : candidates;
  return {
    context: "second",
    word: pickRandom(pool, rng),
    rhymesWith: first.word,
    rhymes: false,
    fallback: true,
  };
}
