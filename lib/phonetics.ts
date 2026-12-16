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
