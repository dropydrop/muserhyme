export const LEXIQUE_VOWELS = new Set([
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

export const LEXIQUE_SEMIVOWELS = new Set(["j", "8", "w"]);

export const LEXIQUE_CONSONANTS = new Set([
  "p",
  "b",
  "t",
  "d",
  "k",
  "g",
  "f",
  "v",
  "s",
  "z",
  "S",
  "Z",
  "m",
  "n",
  "N",
  "l",
  "R",
  "x",
  "G",
]);

export type PhonemeClass = "vowel" | "semivowel" | "consonant";

export function getPhonemeClass(symbol: string): PhonemeClass | undefined {
  if (LEXIQUE_VOWELS.has(symbol)) return "vowel";
  if (LEXIQUE_SEMIVOWELS.has(symbol)) return "semivowel";
  if (LEXIQUE_CONSONANTS.has(symbol)) return "consonant";
  return undefined;
}

export function isLexiquePhoneme(symbol: string): boolean {
  return getPhonemeClass(symbol) !== undefined;
}

export function tokenizePhonemes(phon: string): string[] {
  return Array.from(phon);
}

export function isValidPhonemeSequence(phon: string): boolean {
  if (phon.length === 0) return false;
  return tokenizePhonemes(phon).every((symbol) => isLexiquePhoneme(symbol));
}

export interface PhonemeAnalysis {
  phon: string;
  phonemes: string[];
  vowelPhonemes: string[];
  consonantPhonemes: string[];
  tonicIndex: number | null;
  tonicVowel: string | null;
  rhymeBlock: string[];
  rhymeKey: string | null;
  rhymeSyllables: number | null;
  support: string[];
}

export function analyzePhonemes(phon: string): PhonemeAnalysis {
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

  const vowelPhonemes = phonemes.filter(
    (symbol) => getPhonemeClass(symbol) === "vowel",
  );
  const consonantPhonemes = phonemes.filter(
    (symbol) => getPhonemeClass(symbol) === "consonant",
  );
  const finalSchwa =
    phonemes.length > 0 && phonemes[phonemes.length - 1] === "°";
  let rhymeBlock: string[] = [];
  let rhymeKey: string | null = null;
  let rhymeSyllables: number | null = null;
  let tonicVowel: string | null = null;

  if (tonicIndex !== null) {
    tonicVowel = phonemes[tonicIndex];
    rhymeBlock = phonemes.slice(tonicIndex);
    rhymeKey = rhymeBlock.join("");
    rhymeSyllables = rhymeBlock.filter(
      (symbol) => getPhonemeClass(symbol) === "vowel",
    ).length;
  } else if (finalSchwa) {
    rhymeBlock = ["°"];
    rhymeKey = "°";
    rhymeSyllables = 1;
  }

  const support: string[] = [];
  if (tonicIndex !== null) {
    for (let index = tonicIndex - 1; index >= 0; index -= 1) {
      if (getPhonemeClass(phonemes[index]) !== "consonant") break;
      support.push(phonemes[index]);
    }
  }

  return {
    phon,
    phonemes,
    vowelPhonemes,
    consonantPhonemes,
    tonicIndex,
    tonicVowel,
    rhymeBlock,
    rhymeKey,
    rhymeSyllables,
    support,
  };
}

export function commonPrefixLength(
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

export function longestCommonSubsequencePairs(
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
