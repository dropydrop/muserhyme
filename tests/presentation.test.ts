import test from "node:test";
import assert from "node:assert/strict";
import { groupRhymeMatches } from "../lib/presentation";
import type { RhymeMatch } from "../lib/rhyme-engine";

function makeMatch(
  word: string,
  phon: string,
  frequency: number,
  syllables = 2,
): RhymeMatch {
  return {
    word,
    phon,
    syllables,
    frequency,
    matched: "u",
    rhymeSyllables: syllables,
  };
}

test("regroupement d’affichage : même phon, ordre des groupes et représentant le plus court", () => {
  const matches = [
    makeMatch("pareils", "paREj", 100),
    makeMatch("autre", "otR", 1000),
    makeMatch("pareil", "paREj", 50),
    makeMatch("pareille", "paREj", 500),
    makeMatch("pareilles", "paREj", 100),
  ];

  const groups = groupRhymeMatches(matches);
  assert.equal(groups.length, 2);

  assert.equal(groups[0].match.word, "pareil");
  assert.equal(groups[0].match.phon, "paREj");
  assert.equal(groups[0].count, 4);
  assert.deepEqual(groups[0].otherWords, ["pareils", "pareille", "pareilles"]);
  assert.equal(groups[0].matches.length, 4);

  assert.equal(groups[1].match.word, "autre");
  assert.equal(groups[1].count, 1);
  assert.deepEqual(groups[1].otherWords, []);
});

test("regroupement d’affichage : égalité de longueur puis fréquence, puis ordre alphabétique", () => {
  const byFrequency = groupRhymeMatches([
    makeMatch("abc", "xyz", 10),
    makeMatch("xyz", "xyz", 20),
  ]);
  assert.equal(byFrequency[0].match.word, "xyz");
  assert.equal(byFrequency[0].count, 2);
  assert.deepEqual(byFrequency[0].otherWords, ["abc"]);

  const byWord = groupRhymeMatches([
    makeMatch("zzz", "xyz", 10),
    makeMatch("aaa", "xyz", 10),
  ]);
  assert.equal(byWord[0].match.word, "aaa");
  assert.deepEqual(byWord[0].otherWords, ["zzz"]);
});
