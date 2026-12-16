import test from "node:test";
import assert from "node:assert/strict";
import { loadDictionary } from "../lib/dictionary";
import {
  getConsonantPhonemes,
  getLastVowelPhoneme,
  getRhymeKey,
  getRhymeSyllables,
  getVowelPhonemes,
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

function resultWords(result: ReturnType<typeof searchRhymes>): string[] {
  return result.results.map((candidate) => candidate.word);
}

function resultSet(result: ReturnType<typeof searchRhymes>): Set<string> {
  return new Set(resultWords(result));
}

function isSubsequence(needle: string, haystack: string): boolean {
  let index = 0;
  for (const symbol of needle) {
    index = haystack.indexOf(symbol, index);
    if (index === -1) return false;
    index += 1;
  }
  return true;
}

test("segmentation phonémique : clé de rime et séquences de voyelles et de consonnes", () => {
  assert.equal(getLastVowelPhoneme("b§ZuR"), "u");
  assert.equal(getLastVowelPhoneme("S°m5"), "5");
  assert.equal(getLastVowelPhoneme("9j"), "9");
  assert.equal(getLastVowelPhoneme("fij"), "i");
  assert.equal(getLastVowelPhoneme("k9R"), "9");
  assert.equal(getLastVowelPhoneme("bj5"), "5");
  assert.equal(getLastVowelPhoneme("@f@"), "@");
  assert.equal(getLastVowelPhoneme("Z°"), null);
  assert.equal(getLastVowelPhoneme("n"), null);

  assert.equal(getRhymeKey("b§ZuR"), "uR");
  assert.equal(getRhymeKey("amuR"), "uR");
  assert.equal(getRhymeKey("bl@S°"), "@S°");
  assert.equal(getRhymeKey("tabl"), "abl");
  assert.equal(getRhymeKey("pRobabl°"), "abl°");
  assert.equal(getRhymeKey("solEj"), "Ej");
  assert.equal(getRhymeKey("Z°"), "°");
  assert.equal(getRhymeKey("n"), null);

  assert.deepEqual(getVowelPhonemes("bl@S°"), ["@", "°"]);
  assert.deepEqual(getVowelPhonemes("amuR"), ["a", "u"]);
  assert.deepEqual(getVowelPhonemes("Z°"), ["°"]);
  assert.deepEqual(getVowelPhonemes("n"), []);

  assert.equal(getRhymeSyllables("amuR"), 1);
  assert.equal(getRhymeSyllables("bl@S°"), 2);
  assert.equal(getRhymeSyllables("tabl"), 1);
  assert.equal(getRhymeSyllables("solEj"), 1);
  assert.equal(getRhymeSyllables("Z°"), 1);
  assert.equal(getRhymeSyllables("pRobabl°"), 2);
  assert.equal(getRhymeSyllables("n"), null);

  assert.deepEqual(getConsonantPhonemes("b§ZuR"), ["b", "Z", "R"]);
  assert.deepEqual(getConsonantPhonemes("S°m5"), ["S", "m"]);
  assert.deepEqual(getConsonantPhonemes("Zn"), ["Z", "n"]);
  assert.deepEqual(getConsonantPhonemes("ami"), ["m"]);
  assert.deepEqual(getConsonantPhonemes("wazo"), ["z"]);
  assert.deepEqual(getConsonantPhonemes("j2"), []);
  assert.deepEqual(getConsonantPhonemes("8it"), ["t"]);
  assert.deepEqual(getConsonantPhonemes(""), []);
});

test("normalisation de la requête : espaces, casse et accents", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "  CAFÉ ", { mode: "rimes" });

  assert.equal(result.status, "ok");
  assert.equal(result.normalizedQuery, "café");
  assert.ok(result.results.some((candidate) => candidate.word === "coiffer"));
  assert.ok(!result.results.some((candidate) => candidate.word === "café"));
});

test("recherche d’un mot connu dans les modes rimes, assonances et allitérations", async () => {
  const { entries } = await dictionaryPromise;

  const rimes = searchRhymes(entries, "amour", { mode: "rimes", pageSize: 1000 });
  assert.equal(rimes.status, "ok");
  assert.ok(rimes.results.every((candidate) => candidate.matched === "uR"));
  const rimeWords = new Set(resultWords(rimes));
  assert.ok(rimeWords.has("jour"));
  assert.ok(rimeWords.has("toujours"));
  assert.ok(rimeWords.has("humour"));
  assert.ok(!rimeWords.has("bonheur"));
  assert.ok(!rimeWords.has("coup"));

  const assonances = searchRhymes(entries, "amour", {
    mode: "assonances",
    pageSize: 5000,
  });
  assert.equal(assonances.status, "ok");
  assert.ok(
    assonances.results.every(
      (candidate) => candidate.matched.length > 0 && isSubsequence(candidate.matched, "au"),
    ),
  );
  const assonanceWords = new Set(resultWords(assonances));
  assert.ok(assonanceWords.has("amours"));
  assert.ok(assonanceWords.has("partout"));
  assert.ok(assonanceWords.has("jour"));
  assert.ok(assonanceWords.has("toujours"));
  assert.ok(assonanceWords.has("coup"));

  const alliterations = searchRhymes(entries, "bonjour", {
    mode: "alliterations",
    pageSize: 5000,
  });
  assert.equal(alliterations.status, "ok");
  assert.ok(
    alliterations.results.every(
      (candidate) => candidate.matched.length > 0 && isSubsequence(candidate.matched, "bZR"),
    ),
  );
  const alliterationWords = new Set(resultWords(alliterations));
  assert.ok(alliterationWords.has("jour"));
  assert.ok(alliterationWords.has("bien"));
  assert.ok(alliterationWords.has("bon"));
  assert.ok(alliterationWords.has("beau"));
  assert.ok(
    alliterations.results.some(
      (candidate) => candidate.word === "jour" && candidate.matched === "ZR",
    ),
  );
});

test("le mot cible est exclu des résultats dans tous les modes", async () => {
  const { entries } = await dictionaryPromise;
  for (const mode of ["rimes", "assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "bonjour", { mode });
    assert.equal(result.status, "ok");
    assert.ok(result.results.every((candidate) => candidate.word !== "bonjour"));
  }
});

test("assonance : au moins une voyelle commune, nombre de voyelles puis fréquence", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "amour", {
    mode: "assonances",
    pageSize: 20000,
  });
  const words = resultSet(result);
  const rank = (word: string) => result.results.findIndex((candidate) => candidate.word === word);

  assert.equal(result.status, "ok");
  assert.ok(
    result.results.every(
      (candidate) => candidate.matched.length > 0 && isSubsequence(candidate.matched, "au"),
    ),
  );
  assert.deepEqual(resultWords(result).slice(0, 5), [
    "amours",
    "partout",
    "amoureuse",
    "amoureuses",
    "amoureux",
  ]);
  assert.ok(words.has("amours"));
  assert.ok(words.has("jour"));
  assert.ok(words.has("courir"));
  assert.ok(words.has("toujours"));
  assert.ok(words.has("coup"));
  assert.ok(!words.has("bonheur"));
  assert.ok(!words.has("peur"));
  assert.ok(!words.has("amour"));
  assert.ok(rank("amours") < rank("partout"));
  assert.ok(rank("partout") < rank("jour"));
  assert.ok(rank("amours") < rank("jour"));
  assert.equal(
    result.results.find((candidate) => candidate.word === "amours")?.matched,
    "au",
  );
  assert.equal(
    result.results.find((candidate) => candidate.word === "jour")?.matched,
    "u",
  );
  assert.equal(
    result.results.find((candidate) => candidate.word === "courir")?.matched,
    "u",
  );
});

test("assonance : les semi-voyelles ne sont ni voyelles ni consonnes", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "oeil", {
    mode: "assonances",
    pageSize: 100000,
  });
  const words = resultSet(result);

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "9"));
  assert.ok(words.has("coeur"));
  assert.ok(words.has("fleur"));
  assert.ok(!words.has("peur"));
  assert.ok(words.has("feuille"));
  assert.ok(!words.has("fille"));
  assert.ok(!words.has("oui"));
  assert.ok(!words.has("yeux"));
  assert.ok(!words.has("oeil"));
});

test("assonance : le schwa ° fait partie de la séquence des voyelles", async () => {
  const { entries } = await dictionaryPromise;

  const je = searchRhymes(entries, "je", {
    mode: "assonances",
    pageSize: 20000,
  });
  assert.equal(je.status, "ok");
  assert.ok(je.total > 0);
  assert.ok(je.results.every((candidate) => candidate.matched === "°"));
  assert.ok(!resultSet(je).has("je"));

  const blancheEntry = pickEntries(entries, [["blanche", "bl@S°"]])[0];
  const blanche = searchRhymes(
    [
      blancheEntry,
      { word: "tranche", phon: "tR@S°", syllables: 2, frequency: 5 },
      { word: "je", phon: "Z°", syllables: 1, frequency: 100 },
    ],
    "blanche",
    { mode: "assonances", pageSize: 100 },
  );
  assert.equal(blanche.status, "ok");
  assert.deepEqual(resultWords(blanche), ["tranche", "je"]);
  assert.equal(
    blanche.results.find((candidate) => candidate.word === "tranche")?.matched,
    "@°",
  );
  assert.equal(
    blanche.results.find((candidate) => candidate.word === "je")?.matched,
    "°",
  );
});

test("écho riche : sous-séquence dans le même ordre et nombre de phonèmes communs", () => {
  const assonanceFixture: DictionaryEntry[] = [
    { word: "cible", phon: "abu", syllables: 2, frequency: 10 },
    { word: "echo", phon: "au", syllables: 1, frequency: 10 },
    { word: "inverse", phon: "ua", syllables: 1, frequency: 500 },
    { word: "a", phon: "a", syllables: 1, frequency: 20 },
  ];
  const assonances = searchRhymes(assonanceFixture, "cible", {
    mode: "assonances",
    pageSize: 100,
  });
  assert.equal(assonances.status, "ok");
  assert.deepEqual(resultWords(assonances), ["echo", "inverse", "a"]);
  assert.equal(assonances.results[0].matched, "au");
  assert.equal(assonances.results[1].matched.length, 1);
  assert.equal(assonances.results[2].matched, "a");

  const alliterationFixture: DictionaryEntry[] = [
    { word: "cible", phon: "b§ZuR", syllables: 2, frequency: 10 },
    { word: "jour", phon: "ZuR", syllables: 1, frequency: 20 },
    { word: "inverse", phon: "R°Z°", syllables: 2, frequency: 500 },
    { word: "bon", phon: "b§", syllables: 1, frequency: 100 },
  ];
  const alliterations = searchRhymes(alliterationFixture, "cible", {
    mode: "alliterations",
    pageSize: 100,
  });
  assert.equal(alliterations.status, "ok");
  assert.deepEqual(resultWords(alliterations), ["jour", "inverse", "bon"]);
  assert.equal(alliterations.results[0].matched, "ZR");
  assert.equal(alliterations.results[1].matched.length, 1);
  assert.equal(alliterations.results[2].matched, "b");
});

test("allitération : au moins une consonne commune, pas seulement l’initiale", async () => {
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
  const result = searchRhymes(fixture, "chat", {
    mode: "alliterations",
    pageSize: 100,
  });
  const words = resultSet(result);

  assert.equal(result.status, "ok");
  assert.ok(result.results.every((candidate) => candidate.matched === "S"));
  assert.ok(words.has("chose"));
  assert.ok(words.has("chez"));
  assert.ok(words.has("cheval"));
  assert.ok(words.has("chemin"));
  assert.ok(words.has("chanson"));
  assert.ok(words.has("chaud"));
  assert.ok(words.has("bouche"));
  assert.ok(words.has("marche"));
  assert.ok(words.has("gauche"));
  assert.ok(!words.has("chat"));
});

test("allitérations : aucune consonne donne no_key ; une initiale vocalique ne disqualifie plus", async () => {
  const { entries } = await dictionaryPromise;

  for (const word of ["yeux", "oui"]) {
    const result = searchRhymes(entries, word, {
      mode: "alliterations",
      pageSize: 5000,
    });
    assert.equal(result.status, "no_key", word);
    assert.equal(result.total, 0, word);
    assert.deepEqual(result.results, [], word);
  }

  for (const word of ["amour", "oiseau", "huit"]) {
    const result = searchRhymes(entries, word, {
      mode: "alliterations",
      pageSize: 5000,
    });
    assert.equal(result.status, "ok", word);
    assert.ok(result.total > 0, word);
  }

  const noConsonant = searchRhymes(
    [{ word: "x", phon: "", syllables: 1, frequency: 10 }],
    "x",
    { mode: "alliterations" },
  );
  assert.equal(noConsonant.status, "no_key");
  assert.deepEqual(noConsonant.results, []);

  const noVowel = searchRhymes(
    [{ word: "n", phon: "n", syllables: 1, frequency: 10 }],
    "n",
    { mode: "assonances" },
  );
  assert.equal(noVowel.status, "no_key");
  assert.deepEqual(noVowel.results, []);

  const consonantOnly = searchRhymes(
    [{ word: "n", phon: "n", syllables: 1, frequency: 10 }],
    "n",
    { mode: "alliterations" },
  );
  assert.equal(consonantOnly.status, "ok");
  assert.equal(consonantOnly.total, 0);
});

test("filtre de syllabes : actif uniquement en Rimes", async () => {
  const { entries } = await dictionaryPromise;

  const oneRime = searchRhymes(entries, "amour", {
    mode: "rimes",
    syllables: 1,
  });
  assert.equal(oneRime.status, "ok");
  assert.equal(oneRime.syllableFilter, 1);
  assert.ok(oneRime.results.every((candidate) => candidate.rhymeSyllables === 1));
  const oneWords = new Set(resultWords(oneRime));
  assert.ok(oneWords.has("toujours"));
  assert.ok(oneWords.has("bonjour"));

  const deuxRimes = searchRhymes(entries, "amour", {
    mode: "rimes",
    syllables: 2,
  });
  assert.equal(deuxRimes.syllableFilter, 2);
  assert.ok(deuxRimes.results.every((candidate) => candidate.rhymeSyllables === 2));

  const assOne = searchRhymes(entries, "amour", {
    mode: "assonances",
    syllables: 1,
  });
  const assNone = searchRhymes(entries, "amour", { mode: "assonances" });
  assert.equal(assOne.status, "ok");
  assert.equal(assOne.syllableFilter, null);
  assert.deepEqual(assOne, assNone);

  const allItOne = searchRhymes(entries, "bonjour", {
    mode: "alliterations",
    syllables: 1,
  });
  const allItNone = searchRhymes(entries, "bonjour", { mode: "alliterations" });
  assert.equal(allItOne.status, "ok");
  assert.equal(allItOne.syllableFilter, null);
  assert.deepEqual(allItOne, allItNone);
});

test("variante retenue selon le filtre de syllabes en Rimes", async () => {
  const fixture: DictionaryEntry[] = [
    { word: "blanche", phon: "bl@S°", syllables: 2, frequency: 100 },
    { word: "franche", phon: "fR@S°", syllables: 2, frequency: 90 },
    { word: "table", phon: "tabl", syllables: 1, frequency: 80 },
  ];

  const un = searchRhymes(fixture, "blanche", { mode: "rimes", syllables: 1 });
  assert.equal(un.status, "ok");
  assert.equal(un.total, 0);
  assert.deepEqual(un.results, []);

  const deux = searchRhymes(fixture, "blanche", { mode: "rimes", syllables: 2 });
  assert.equal(deux.status, "ok");
  assert.equal(deux.total, 1);
  assert.equal(deux.results[0].word, "franche");
  assert.equal(deux.results[0].phon, "fR@S°");
  assert.equal(deux.results[0].rhymeSyllables, 2);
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
  assert.equal(new Set(resultWords(firstPage)).size, 50);
  assert.equal(new Set(resultWords(secondPage)).size, 50);
  const firstPageWords = new Set(resultWords(firstPage));
  assert.ok(secondPage.results.every((candidate) => !firstPageWords.has(candidate.word)));
  assert.ok(
    firstPage.results.every(
      (candidate) => candidate.matched.length > 0 && isSubsequence(candidate.matched, "au"),
    ),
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
    ["amie", "oui"],
  );
  assert.deepEqual(
    page2.results.map((candidate) => candidate.word),
    ["petit", "petite"],
  );
  assert.deepEqual(
    page3.results.map((candidate) => candidate.word),
    ["fils"],
  );
  assert.equal(page3.results[0].phon, "fis");
  assert.equal(page99.page, 3);
  assert.deepEqual(page99.results, page3.results);
});

test("graphie inconnue : modes phonétiques indisponibles", async () => {
  const { entries } = await dictionaryPromise;

  for (const mode of ["rimes", "assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "xyzabc", { mode });
    assert.equal(result.status, "phonetics_unavailable", mode);
    assert.equal(result.total, 0);
    assert.equal(result.totalPages, 0);
    assert.deepEqual(result.results, []);
  }
});

test("requête vide : état explicite dans tous les modes", async () => {
  const { entries } = await dictionaryPromise;
  for (const mode of ["rimes", "assonances", "alliterations"] as const) {
    const result = searchRhymes(entries, "   ", { mode });
    assert.equal(result.status, "empty_query", mode);
    assert.equal(result.total, 0);
    assert.deepEqual(result.results, []);
  }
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
  assert.equal(new Set(resultWords(result)).size, 5);

  const filsEntries = result.results.filter((candidate) => candidate.word === "fils");
  assert.equal(filsEntries.length, 1);
  assert.equal(filsEntries[0].phon, "fis");
  assert.equal(filsEntries[0].frequency, 480.15);
  assert.ok(!result.results.some((candidate) => candidate.word === "ami"));
});

test("assonance café : nombre de voyelles communes avant la fréquence", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "café", {
    mode: "assonances",
    pageSize: 100000,
  });
  const words = resultSet(result);
  const rank = (word: string) => result.results.findIndex((candidate) => candidate.word === word);
  const matchFor = (word: string) =>
    result.results.find((candidate) => candidate.word === word);

  assert.equal(result.status, "ok");
  assert.ok(
    result.results.every(
      (candidate) => candidate.matched.length > 0 && isSubsequence(candidate.matched, "ae"),
    ),
  );
  assert.ok(words.has("cafés"));
  assert.ok(words.has("été"));
  assert.ok(words.has("coiffer"));
  assert.ok(words.has("coiffé"));
  assert.ok(words.has("bouffer"));
  assert.ok(!words.has("être"));
  assert.ok(!words.has("père"));
  assert.ok(!words.has("paix"));
  assert.ok(!result.results.some((candidate) => candidate.word === "café"));
  assert.equal(matchFor("cafés")?.matched, "ae");
  assert.equal(matchFor("coiffer")?.matched, "ae");
  assert.equal(matchFor("coiffé")?.matched, "ae");
  assert.equal(matchFor("été")?.matched, "e");
  assert.equal(matchFor("bouffer")?.matched, "e");
  assert.ok(rank("cafés") >= 0 && rank("cafés") < rank("été"));
  assert.ok(rank("coiffer") >= 0 && rank("coiffer") < rank("été"));
  assert.ok(rank("été") >= 0 && rank("été") < rank("bouffer"));
});

test("scoring assonance : nombre de phonèmes communs puis fréquence, sans plafond ni diversification", () => {
  const fixture: DictionaryEntry[] = [
    { word: "chat", phon: "Sa", syllables: 1, frequency: 100 },
    { word: "trucha", phon: "tRySa", syllables: 2, frequency: 100 },
    { word: "truchât", phon: "tRySa", syllables: 2, frequency: 100 },
    { word: "marcha", phon: "maRSa", syllables: 2, frequency: 90 },
    { word: "branla", phon: "bRa§la", syllables: 2, frequency: 150 },
  ];
  const result = searchRhymes(fixture, "chat", {
    mode: "assonances",
    pageSize: 100,
  });

  assert.equal(result.status, "ok");
  assert.deepEqual(
    resultWords(result),
    ["branla", "trucha", "truchât", "marcha"],
  );
});

test("dérivés directs : homophonie exacte avant la fréquence, pas de plafond", () => {
  const fixture: DictionaryEntry[] = [
    { word: "amour", phon: "amuR", syllables: 2, frequency: 100 },
    { word: "pour", phon: "puR", syllables: 1, frequency: 500 },
    { word: "amours", phon: "amuR", syllables: 2, frequency: 1000 },
  ];
  const result = searchRhymes(fixture, "amour", {
    mode: "rimes",
    pageSize: 100,
  });

  assert.equal(result.status, "ok");
  assert.deepEqual(resultWords(result), ["amours", "pour"]);
});

test("Rimes : amour — top 5 attendu", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "amour", { mode: "rimes", pageSize: 5 });

  assert.equal(result.status, "ok");
  assert.equal(result.total, 61);
  assert.deepEqual(resultWords(result), [
    "amours",
    "humour",
    "pour",
    "toujours",
    "jour",
  ]);
  assert.ok(result.results.every((candidate) => candidate.rhymeSyllables === 1));
});

test("Rimes : chat — top 5 attendu", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "chat", { mode: "rimes", pageSize: 5 });

  assert.equal(result.status, "ok");
  assert.equal(result.total, 3613);
  assert.deepEqual(resultWords(result), [
    "chats",
    "chercha",
    "cherchas",
    "cherchât",
    "marcha",
  ]);
});

test("Rimes : amour avec syllabes=1 inclut toujours et bonjour", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "amour", {
    mode: "rimes",
    syllables: 1,
    pageSize: 1000,
  });

  assert.equal(result.status, "ok");
  assert.equal(result.syllableFilter, 1);
  const words = new Set(resultWords(result));
  assert.ok(words.has("toujours"));
  assert.ok(words.has("bonjour"));
  assert.ok(result.results.every((candidate) => candidate.rhymeSyllables === 1));
});

test("Rimes : blanche — clé @S°, 2 syllabes de rime, je absente", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "blanche", { mode: "rimes", pageSize: 1000 });

  assert.equal(result.status, "ok");
  assert.equal(getRhymeKey("bl@S°"), "@S°");
  assert.equal(getRhymeSyllables("bl@S°"), 2);
  const words = new Set(resultWords(result));
  assert.ok(!words.has("je"));
});

test("Rimes : table — clé abl, 1 syllabe de rime, limite du e muet", () => {
  assert.equal(getRhymeKey("tabl"), "abl");
  assert.equal(getRhymeSyllables("tabl"), 1);
  assert.equal(getRhymeKey("pRobabl°"), "abl°");
});

test("Rimes : soleil avec syllabes=1 — pareil, appareil, vieil présents", async () => {
  const { entries } = await dictionaryPromise;
  const result = searchRhymes(entries, "soleil", {
    mode: "rimes",
    syllables: 1,
    pageSize: 1000,
  });

  assert.equal(result.status, "ok");
  assert.equal(result.syllableFilter, 1);
  const words = new Set(resultWords(result));
  assert.ok(words.has("pareil"));
  assert.ok(words.has("appareil"));
  assert.ok(words.has("vieil"));
  assert.ok(result.results.every((candidate) => candidate.rhymeSyllables === 1));

  const top5 = searchRhymes(entries, "soleil", { mode: "rimes", pageSize: 5 });
  assert.deepEqual(resultWords(top5), [
    "soleils",
    "balaye",
    "balayent",
    "essaye",
    "essayes",
  ]);
});
