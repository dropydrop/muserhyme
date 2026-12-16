export function normalizeWord(word: string): string {
  return word.normalize("NFC").trim().toLowerCase();
}
