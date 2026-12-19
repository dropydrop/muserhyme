import { isFunctionWord } from "./analyzer";
import { normalizeWord } from "./normalize";

export const FREESTYLE_MIN_FREQUENCY = 10;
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

function sameWord(a: string, b: string): boolean {
  return normalizeKey(a) === normalizeKey(b);
}

function normalizeUsedWords(words: readonly string[]): Set<string> {
  const used = new Set<string>();
  for (const word of words) {
    used.add(normalizeKey(word));
  }
  return used;
}

export function findFreestyleWord(
  candidates: readonly FreestyleWord[],
  word: string,
): FreestyleWord | null {
  return candidates.find((candidate) => sameWord(candidate.word, word)) ?? null;
}

function getRhymeFamily(
  candidates: readonly FreestyleWord[],
  first: FreestyleWord,
): readonly FreestyleWord[] {
  return candidates.filter(
    (candidate) =>
      candidate.rhymeKey === first.rhymeKey &&
      !sameWord(candidate.word, first.word),
  );
}

export function getFreestyleRhymeCandidates(
  candidates: readonly FreestyleWord[],
  firstWord: string,
): readonly FreestyleWord[] {
  const first = findFreestyleWord(candidates, firstWord);
  if (!first) return [];
  return getRhymeFamily(candidates, first);
}

export function getFreestyleEligibleTargets(
  candidates: readonly FreestyleWord[],
): readonly FreestyleWord[] {
  const familyWordsByKey = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    if (!candidate.rhymeKey) continue;
    let words = familyWordsByKey.get(candidate.rhymeKey);
    if (!words) {
      words = new Set<string>();
      familyWordsByKey.set(candidate.rhymeKey, words);
    }
    words.add(normalizeKey(candidate.word));
  }
  return candidates.filter((candidate) => {
    if (!candidate.rhymeKey) return false;
    const familyWords = familyWordsByKey.get(candidate.rhymeKey);
    return (
      familyWords !== undefined &&
      familyWords.size >= 2 &&
      familyWords.has(normalizeKey(candidate.word))
    );
  });
}

export function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const raw = rng();
  const safe = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999) : 0;
  return items[Math.floor(safe * items.length)];
}

export function drawFreestyleFirst(
  candidates: readonly FreestyleWord[],
  rng: () => number = Math.random,
  usedWords: readonly string[] = [],
): FreestyleDraw | null {
  const eligible = getFreestyleEligibleTargets(candidates);
  if (eligible.length === 0) return null;
  const used = normalizeUsedWords(usedWords);
  const unused = eligible.filter(
    (candidate) => !used.has(normalizeKey(candidate.word)),
  );
  const pool = unused.length > 0 ? unused : eligible;
  return {
    context: "first",
    word: pickRandom(pool, rng),
    rhymesWith: null,
    rhymes: null,
    fallback: false,
  };
}

export function drawFreestyleSecond(
  candidates: readonly FreestyleWord[],
  firstWord: string,
  rng: () => number = Math.random,
  usedWords: readonly string[] = [],
): FreestyleDraw | null {
  const first = findFreestyleWord(candidates, firstWord);
  if (!first) return null;

  const family = getRhymeFamily(candidates, first);
  if (family.length === 0) return null;

  const used = normalizeUsedWords(usedWords);
  const unusedFamily = family.filter(
    (candidate) => !used.has(normalizeKey(candidate.word)),
  );
  const pool = unusedFamily.length > 0 ? unusedFamily : family;
  return {
    context: "second",
    word: pickRandom(pool, rng),
    rhymesWith: first.word,
    rhymes: true,
    fallback: false,
  };
}
