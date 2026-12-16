import test from "node:test";
import assert from "node:assert/strict";
import { loadDictionary } from "../lib/dictionary";
import {
  getInitialConsonant,
  getLastVowelPhoneme,
  longestCommonSuffix,
  searchRhymes,
} from "../lib/rhyme-engine";
import type { DictionaryEntry } from "../lib/types";

const dictionaryPromise = loadDictionary();

function pickEntries(
  entries: readonly DictionaryEntry[],
  specs: Array<[word: string, phon: string]>,
): DictionaryEntry[] {
  return specs.map(([word, phon]) => {
    const entry = entries.find((candidate) => candidate.word === word && candidate.phon === phon);
    if (!entry) {
      throw new Error(`Entrée réelle introuvable : ${word} / ${phon}`);
    }
    return entry;
  });
}

test("segmentation phonémique : dernière voyelle et consonne initiale", () => {
  assert.equal(getLastVowelPhoneme("b§ZuR"), "u");
  assert.equal(getLastVowelPhoneme("S°m5"), "5");
  assert.equal(getLastVowelPhoneme("9j"), "9");
  assert.equal(getLastVowelPhoneme("fij"), "i");
  assert.equal(getLastVowelPhoneme("k9R"), "9");
  assert.equal(getLastVowelPhoneme("bj5"), "5");
  assert.equal(getLastVowelPhoneme("@f@"), "@");
  assert.equal(getLastVowelPhoneme("Z°"), "°");
  assert.equal(getLastVowelPhoneme("n"), null);

  assert.equal(getInitialConsonant("b§ZuR"), "b");
  assert.equal(getInitialConsonant("S°m5"), "S");
  assert.equal(getInitialConsonant("Zn"), "Z");
  assert.equal(getInitialConsonant("ami"), null);
  assert.equal(getInitialConsonant("wazo"), null);
  assert.equal(getInitialConsonant("j2"), null);
  assert.equal(getInitialConsonant("8it"), null);
  assert.equal(getInitialConsonant(""), null);
});

test("suffixe orthographique commun en unités Unicode, accents conservés", () => {
  assert.equal(longestCommonSuffix("amour", "bonjour"), "our");
  assert.equal(longestCommonSuffix("café", "cafe"), "");
  assert.equal(longestCommonSuffix("café", "été"), "é");
  assert.equal(longestCommonSuffix("fille", "bille"), "ille");
});

test("recherche d'un mot connu dans les trois modes", async () => {
  const { entries } = await dictionaryPromise;

  const assonances = searchRhymes(entries, "amour", { mode: "assonances" });
  assert.equal(assonances.status, "ok");
  assert.ok(assonances.total > 0);
  assert.ok(assonances.results.every((result) => result.matched === "u"));
  const assonanceWords = new Set(assonances.results.map((result) => result.word));
  assert.ok(assonanceWords.has("jour"));
  assert.ok(assonanceWords.has("toujours"));
  assert.ok(assonanceWords.has("coup"));

  const alliterations = searchRhymes(entries, "bonjour", { mode: "alliterations" });
  assert.equal(alliterations.status, "ok");
  assert.ok(alliterations.results.every((result) => result.matched === "b"));
  const alliterationWords = new Set(alliterations.results.map((result) => result.word));
  assert.ok(alliterationWords.has("bien"));
  assert.ok(alliterationWords.has("bon"));
  assert.ok(alliterationWords.has("beau"));

  const lettres = searchRhymes(entries, "amour", { mode: "lettres" });
  assert.equal(lettres.status, "ok");
  assert.ok(lettres.results.every((result) => result.suffixLength !== null));
  const jour = lettres.results.find((result) => result.word === "jour");
  assert.equal(jour?.matched, "our");
  assert.equal(jour?.suffixLength, 3);
  assert.equal(lettres.results[0].word, "humour");
  assert.equal(lettres.results[0].matched, "mour");
  assert.equal(lettres.results[0].suffixLength, 4);
  assert.equal(lettres.results[1].word, "pour");
  assert.equal(lettres.results[1].matched, "our");
});

test("le mot cible est exclu des résultats dans tous les modes", async () => {
  const { entries } = await dictionaryPromise;
  for (const mode of ["lettres", "assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "bonjour", { mode });
    assert.equal(result.status, "ok");
    assert.ok(result.results.every((candidate) => candidate.word !== "bonjour"));
  }

  const fils = searchRhymes(entries, "fils", { mode: "lettres" });
  assert.ok(fils.results.every((candidate) => candidate.word !== "fils"));
});

test("assonance : dernière voyelle seule, pas la rime phonétique complète", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "amour", { mode: "assonances" });
  const words = new Set(result.results.map((candidate) => candidate.word));

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "u"));
  assert.ok(words.has("jour"));
  assert.ok(words.has("coup"));
  assert.ok(words.has("toujours"));
  assert.ok(!words.has("bonheur"));
  assert.ok(!words.has("courir"));
  assert.ok(!words.has("peur"));
});

test("assonance : les semi-voyelles ne sont ni voyelles ni consonnes", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "oeil", { mode: "assonances" });
  const words = new Set(result.results.map((candidate) => candidate.word));

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "9"));
  assert.ok(words.has("coeur"));
  assert.ok(words.has("fleur"));
  assert.ok(!words.has("fille"));
  assert.ok(!words.has("peur"));
  assert.ok(!words.has("oeil"));
});

test("assonance : le schwa final ° est une voyelle documentée", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "je", { mode: "assonances" });
  const words = new Set(result.results.map((candidate) => candidate.word));

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "°"));
  assert.ok(words.has("de"));
  assert.ok(words.has("que"));
  assert.ok(words.has("le"));
  assert.ok(!words.has("je"));
});

test("allitération : consonne initiale, pas consonne finale", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["chat", "Sa"],
    ["chose", "Soz"],
    ["chez", "Se"],
    ["cheval", "S°val"],
    ["chemin", "S°m5"],
    ["chanson", "S@s§"],
    ["chaud", "So"],
    ["bouche", "buS"],
    ["marche", "maRS"],
    ["gauche", "goS"],
  ]);
  const result = searchRhymes(fixture, "chat", { mode: "alliterations" });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.results.map((candidate) => [candidate.word, candidate.matched]),
    [
      ["chose", "S"],
      ["chez", "S"],
      ["cheval", "S"],
      ["chemin", "S"],
      ["chanson", "S"],
      ["chaud", "S"],
    ],
  );
  const words = new Set(result.results.map((candidate) => candidate.word));
  assert.ok(!words.has("bouche"));
  assert.ok(!words.has("marche"));
  assert.ok(!words.has("gauche"));
  assert.ok(!words.has("chat"));
});

test("allitération : pas de clé pour un mot à initiale vocalique ou semi-vocalique", async () => {
  const { entries } = await dictionaryPromise;
  for (const word of ["amour", "oiseau", "yeux", "huit", "est"]) {
    const result = searchRhymes(entries, word, { mode: "alliterations" });
    assert.equal(result.status, "no_key", word);
    assert.equal(result.total, 0);
    assert.deepEqual(result.results, []);
  }
});

test("filtre de syllabes exact en assonance et en lettres", async () => {
  const { entries } = await dictionaryPromise;

  const oneSyllable = searchRhymes(entries, "amour", {
    mode: "assonances",
    syllables: 1,
  });
  assert.equal(oneSyllable.status, "ok");
  assert.ok(oneSyllable.results.every((candidate) => candidate.syllables === 1));
  const oneWords = new Set(oneSyllable.results.map((candidate) => candidate.word));
  assert.ok(oneWords.has("jour"));
  assert.ok(oneWords.has("coup"));
  assert.ok(!oneWords.has("toujours"));
  assert.ok(!oneWords.has("bonjour"));

  const twoSyllables = searchRhymes(entries, "amour", {
    mode: "assonances",
    syllables: 2,
  });
  assert.equal(twoSyllables.status, "ok");
  assert.ok(twoSyllables.results.every((candidate) => candidate.syllables === 2));
  const twoWords = new Set(twoSyllables.results.map((candidate) => candidate.word));
  assert.ok(twoWords.has("toujours"));
  assert.ok(twoWords.has("bonjour"));
  assert.ok(!twoWords.has("jour"));
  assert.ok(!twoWords.has("coup"));

  const lettersOne = searchRhymes(entries, "amour", {
    mode: "lettres",
    syllables: 1,
  });
  assert.equal(lettersOne.status, "ok");
  assert.ok(lettersOne.results.every((candidate) => candidate.syllables === 1));
  assert.ok(!lettersOne.results.some((candidate) => candidate.word === "bonheur"));
});

test("variante retenue selon le filtre de syllabes", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["enfant", "@f@"],
    ["parent", "paR@"],
    ["parent", "paR"],
  ]);

  const withoutFilter = searchRhymes(fixture, "enfant", { mode: "assonances" });
  assert.equal(withoutFilter.status, "ok");
  assert.equal(withoutFilter.total, 1);
  assert.equal(withoutFilter.results[0].word, "parent");
  assert.equal(withoutFilter.results[0].phon, "paR@");
  assert.equal(withoutFilter.results[0].syllables, 2);
  assert.equal(withoutFilter.results[0].frequency, 188.38);
  assert.equal(withoutFilter.results[0].matched, "@");

  const oneSyllable = searchRhymes(fixture, "enfant", {
    mode: "assonances",
    syllables: 1,
  });
  assert.equal(oneSyllable.status, "ok");
  assert.equal(oneSyllable.total, 0);
  assert.deepEqual(oneSyllable.results, []);

  const twoSyllables = searchRhymes(fixture, "enfant", {
    mode: "assonances",
    syllables: 2,
  });
  assert.equal(twoSyllables.total, 1);
  assert.equal(twoSyllables.results[0].phon, "paR@");
});

test("mots accentués : lettres conservent les accents et la casse est normalisée", async () => {
  const { entries } = await dictionaryPromise;

  const accented = searchRhymes(entries, "  CAFÉ ", { mode: "lettres" });
  assert.equal(accented.status, "ok");
  assert.equal(accented.normalizedQuery, "café");
  assert.equal(accented.results[0].word, "bouffé");
  assert.equal(accented.results[0].matched, "fé");
  assert.equal(accented.results[0].suffixLength, 2);
  const ete = accented.results.find((candidate) => candidate.word === "été");
  assert.equal(ete?.matched, "é");
  assert.equal(ete?.suffixLength, 1);
  assert.ok(!accented.results.some((candidate) => candidate.word === "café"));
  assert.ok(!accented.results.some((candidate) => candidate.word === "être"));
  assert.ok(!accented.results.some((candidate) => candidate.word === "année"));

  const unaccented = searchRhymes(entries, "cafe", {
    mode: "lettres",
    pageSize: 5000,
  });
  assert.equal(unaccented.status, "ok");
  assert.equal(unaccented.results.length, unaccented.total);
  assert.ok(unaccented.results.some((candidate) => candidate.word === "être"));
  assert.ok(unaccented.results.some((candidate) => candidate.word === "année"));
  assert.ok(!unaccented.results.some((candidate) => candidate.word === "été"));
  assert.ok(!unaccented.results.some((candidate) => candidate.word === "café"));
});

test("assonance exacte e / E sur mot accentué", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "café", { mode: "assonances" });
  const words = new Set(result.results.map((candidate) => candidate.word));

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "e"));
  assert.ok(words.has("été"));
  assert.ok(!words.has("être"));
  assert.ok(!words.has("père"));
  assert.ok(!words.has("paix"));
  assert.ok(!words.has("café"));
});

test("homographes : toutes les prononciations du mot cible sont utilisées", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["est", "e"],
    ["est", "Est"],
    ["été", "ete"],
    ["café", "kafe"],
    ["être", "EtR"],
    ["père", "pER"],
  ]);

  const result = searchRhymes(fixture, "est", { mode: "assonances" });
  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.results.map((candidate) => [candidate.word, candidate.matched]),
    [
      ["été", "e"],
      ["être", "E"],
      ["père", "E"],
      ["café", "e"],
    ],
  );
  assert.ok(result.results.every((candidate) => candidate.word !== "est"));
});

test("déduplication des résultats : une seule ligne par graphie, meilleure variante", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["ami", "ami"],
    ["amie", "ami"],
    ["oui", "wi"],
    ["petit", "p°ti"],
    ["petite", "p°tit"],
    ["fils", "fis"],
    ["fils", "fil"],
  ]);

  const result = searchRhymes(fixture, "ami", { mode: "assonances" });
  assert.equal(result.status, "ok");
  assert.equal(result.total, 5);
  assert.equal(new Set(result.results.map((candidate) => candidate.word)).size, 5);

  const filsEntries = result.results.filter((candidate) => candidate.word === "fils");
  assert.equal(filsEntries.length, 1);
  assert.equal(filsEntries[0].phon, "fis");
  assert.equal(filsEntries[0].frequency, 480.15);
  assert.equal(result.results.some((candidate) => candidate.word === "ami"), false);
});

test("tri lettres : longueur du suffixe commun puis fréquence", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["amour", "amuR"],
    ["pour", "puR"],
    ["jour", "ZuR"],
    ["bonjour", "b§ZuR"],
    ["fleur", "fl9R"],
    ["bonheur", "bon9R"],
    ["coup", "ku"],
    ["toujours", "tuZuR"],
    ["cours", "kuR"],
  ]);

  const result = searchRhymes(fixture, "amour", { mode: "lettres" });
  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.results.map((candidate) => [
      candidate.word,
      candidate.matched,
      candidate.suffixLength,
    ]),
    [
      ["pour", "our", 3],
      ["jour", "our", 3],
      ["bonjour", "our", 3],
      ["fleur", "ur", 2],
      ["bonheur", "ur", 2],
    ],
  );
});

test("tri et pagination déterministes avec 50 résultats par défaut", async () => {
  const { entries } = await dictionaryPromise;
  const firstPage = searchRhymes(entries, "amour", { mode: "assonances" });
  const secondPage = searchRhymes(entries, "amour", { mode: "assonances", page: 2 });

  assert.equal(firstPage.status, "ok");
  assert.equal(firstPage.pageSize, 50);
  assert.ok(firstPage.total > 100);
  assert.equal(firstPage.results.length, 50);
  assert.equal(firstPage.totalPages, Math.ceil(firstPage.total / 50));
  assert.equal(secondPage.results.length, 50);
  assert.equal(new Set(firstPage.results.map((candidate) => candidate.word)).size, 50);
  assert.equal(
    firstPage.results.at(-1)!.frequency >= secondPage.results[0].frequency,
    true,
  );
  assert.deepEqual(
    searchRhymes(entries, "amour", { mode: "assonances" }).results,
    firstPage.results,
  );
});

test("pagination : pages stables, bornage et déduplication", async () => {
  const { entries } = await dictionaryPromise;
  const fixture = pickEntries(entries, [
    ["ami", "ami"],
    ["amie", "ami"],
    ["oui", "wi"],
    ["petit", "p°ti"],
    ["petite", "p°tit"],
    ["fils", "fis"],
    ["fils", "fil"],
  ]);

  const page1 = searchRhymes(fixture, "ami", {
    mode: "assonances",
    page: 1,
    pageSize: 2,
  });
  const page2 = searchRhymes(fixture, "ami", {
    mode: "assonances",
    page: 2,
    pageSize: 2,
  });
  const page3 = searchRhymes(fixture, "ami", {
    mode: "assonances",
    page: 3,
    pageSize: 2,
  });
  const page99 = searchRhymes(fixture, "ami", {
    mode: "assonances",
    page: 99,
    pageSize: 2,
  });

  assert.equal(page1.total, 5);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.page, 1);
  assert.deepEqual(
    page1.results.map((candidate) => candidate.word),
    ["oui", "petit"],
  );
  assert.deepEqual(
    page2.results.map((candidate) => candidate.word),
    ["petite", "amie"],
  );
  assert.deepEqual(
    page3.results.map((candidate) => candidate.word),
    ["fils"],
  );
  assert.equal(page3.results[0].phon, "fis");
  assert.equal(page99.page, 3);
  assert.deepEqual(page99.results, page3.results);
});

test("graphie inconnue : lettres disponible, modes phonétiques indisponibles", async () => {
  const { entries } = await dictionaryPromise;

  for (const mode of ["assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "xyzabc", { mode });
    assert.equal(result.status, "phonetics_unavailable", mode);
    assert.equal(result.total, 0);
    assert.equal(result.totalPages, 0);
    assert.deepEqual(result.results, []);
  }

  const letters = searchRhymes(entries, "xyzabc", { mode: "lettres" });
  assert.equal(letters.status, "ok");
  assert.equal(letters.results[0].word, "avec");
  assert.equal(letters.results[0].matched, "c");
  assert.equal(letters.results[0].suffixLength, 1);
});

test("requête vide : état explicite dans tous les modes", async () => {
  const { entries } = await dictionaryPromise;
  for (const mode of ["lettres", "assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "   ", { mode });
    assert.equal(result.status, "empty_query", mode);
    assert.equal(result.total, 0);
    assert.deepEqual(result.results, []);
  }
});
