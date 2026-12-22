export function normalizeWord(word: string): string {
  return word.normalize("NFC").trim().toLowerCase();
}

export function normalizeSearchWord(word: string): string {
  return normalizeWord(word).replace(/[’‘]/g, "'");
}

export function foldLigatures(value: string): string {
  return value
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae");
}

export function stripDiacritics(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}
