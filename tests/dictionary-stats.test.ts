import test from "node:test";
import assert from "node:assert/strict";
import { computeDictionaryStats } from "../lib/dictionary-stats";
import type { DictionaryEntry } from "../lib/types";

const FIXTURE: DictionaryEntry[] = [
  { word: "amour", phon: "amuR", syllables: 2, frequency: 458.27 },
  { word: "bonjour", phon: "b§ZuR", syllables: 2, frequency: 570.57 },
  { word: "jour", phon: "ZuR", syllables: 1, frequency: 1061.92 },
  { word: "café", phon: "kafe", syllables: 2, frequency: 163.56 },
  { word: "bonheur", phon: "bon9R", syllables: 2, frequency: 78.74 },
  { word: "oeil", phon: "9j", syllables: 1, frequency: 413.04 },
  { word: "n", phon: "n", syllables: 1, frequency: 20 },
];

test("statistiques globales définies proprement", () => {
  const stats = computeDictionaryStats(FIXTURE);

  assert.equal(stats.words, 7);
  assert.equal(stats.endings, 4);
  assert.equal(stats.vowels, 6);
  assert.equal(stats.consonants, 7);
});

test("les semi-voyelles ne sont comptées ni comme voyelles ni comme consonnes", () => {
  const stats = computeDictionaryStats([
    { word: "oeil", phon: "9j", syllables: 1, frequency: 413.04 },
  ]);

  assert.deepEqual(stats, { words: 1, endings: 1, vowels: 1, consonants: 0 });
});
