import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DictionaryBuildError,
  buildDictionaryFiles,
  parseDemoJson,
  parseLexiqueTsv,
  serializeDictionary,
  type BuildResult,
} from "../scripts/build-dictionary-lib";
import { DICTIONARY_FILENAME, DICTIONARY_META_FILENAME, DEMO_FILENAME } from "../lib/dictionary";
import type { DictionaryEntry, DictionaryMeta } from "../lib/types";

const HEADER = "ortho\tphon\tnbsyll\tfreqlemfilms2";

function makeTsv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n") + "\n";
}

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "muserhyme-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function findEntry(entries: DictionaryEntry[], word: string, phon: string, syllables: number) {
  return entries.find(
    (entry) => entry.word === word && entry.phon === phon && entry.syllables === syllables,
  );
}

test("parseLexiqueTsv signale les colonnes manquantes", () => {
  assert.throws(
    () => parseLexiqueTsv("ortho\tphon\tnbsyll\nbon\tb§\t1\n"),
    (error: unknown) => {
      assert.ok(error instanceof DictionaryBuildError);
      assert.match(error.message, /freqlemfilms2/);
      return true;
    },
  );
  assert.throws(
    () => parseLexiqueTsv("ortho\tphon\tfreqlemfilms2\nbon\tb§\t10\n"),
    /nbsyll/,
  );
  assert.throws(() => parseLexiqueTsv("   \n\n"), /vide/);
});

test("parseLexiqueTsv ignore les lignes aux valeurs invalides", () => {
  const result = parseLexiqueTsv(
    makeTsv(
      "bon\tb§\t1\t100",
      "\tb§\t1\t100",
      "chat\tS?\t1\t100",
      "chat\tS a\t1\t100",
      "chat\tSa\tdeux\t100",
      "chat\tSa\t2.5\t100",
      "chat\tSa\t1\tabc",
      "chat\tSa",
    ),
  );

  assert.equal(result.stats.totalRows, 8);
  assert.equal(result.stats.invalidRows, 7);
  assert.equal(result.stats.filteredRows, 0);
  assert.equal(result.entries.length, 1);
  assert.deepEqual(result.entries[0], { word: "bon", phon: "b§", syllables: 1, frequency: 100 });
});

test("parseLexiqueTsv applique les filtres fréquence, longueur et syllabes", () => {
  const result = parseLexiqueTsv(
    makeTsv(
      "bon\tb§\t1\t5",
      "bas\tba\t1\t4.99",
      "abcdefghijklmnop\ta\t1\t50",
      "abcdefghijklmnopq\ta\t1\t50",
      "un\t5\t1\t50",
      "cinq\tS5k\t5\t50",
      "zero\tzeRo\t0\t50",
      "six\tSis\t6\t50",
    ),
  );

  assert.equal(result.stats.totalRows, 8);
  assert.equal(result.stats.filteredRows, 4);
  assert.equal(result.stats.invalidRows, 0);
  assert.deepEqual(
    result.entries.map((entry) => entry.word),
    ["abcdefghijklmnop", "cinq", "un", "bon"],
  );
  assert.equal(findEntry(result.entries, "bas", "ba", 1), undefined);
  assert.equal(findEntry(result.entries, "abcdefghijklmnopq", "a", 1), undefined);
  assert.equal(findEntry(result.entries, "zero", "zeRo", 0), undefined);
  assert.equal(findEntry(result.entries, "six", "Sis", 6), undefined);
  assert.equal(findEntry(result.entries, "bon", "b§", 1)?.frequency, 5);
});

test("déduplication stricte, fréquence maximale et variantes conservées", () => {
  const result = parseLexiqueTsv(
    makeTsv(
      "fils\tfis\t1\t20",
      "fils\tfil\t1\t30",
      "fils\tfis\t1\t50",
      "FILS\tfis\t1\t10",
      "fils\tfis\t2\t15",
      "café\tkafe\t2\t40",
      "cafe\tkafe\t2\t35",
      "cafe\u0301\tkafe\t2\t45",
    ),
  );

  assert.equal(result.stats.totalRows, 8);
  assert.equal(result.stats.invalidRows, 0);
  assert.equal(result.stats.filteredRows, 0);
  assert.equal(result.stats.duplicateRows, 3);
  assert.equal(result.entries.length, 5);

  assert.deepEqual(findEntry(result.entries, "fils", "fis", 1), {
    word: "fils",
    phon: "fis",
    syllables: 1,
    frequency: 50,
  });
  assert.deepEqual(findEntry(result.entries, "fils", "fil", 1), {
    word: "fils",
    phon: "fil",
    syllables: 1,
    frequency: 30,
  });
  assert.deepEqual(findEntry(result.entries, "fils", "fis", 2), {
    word: "fils",
    phon: "fis",
    syllables: 2,
    frequency: 15,
  });

  assert.deepEqual(findEntry(result.entries, "café", "kafe", 2), {
    word: "café",
    phon: "kafe",
    syllables: 2,
    frequency: 45,
  });
  assert.deepEqual(findEntry(result.entries, "cafe", "kafe", 2), {
    word: "cafe",
    phon: "kafe",
    syllables: 2,
    frequency: 35,
  });
});

test("l'ordre du JSON est déterministe et indépendant de l'ordre des lignes", () => {
  const rows = [
    "zeta\tzeta\t2\t10",
    "alpha\talfa\t2\t10",
    "beta\tbeta\t2\t20",
    "beta\tbEta\t3\t20",
    "gamma\tgama\t2\t5",
  ];
  const first: BuildResult = parseLexiqueTsv(makeTsv(...rows));
  const second: BuildResult = parseLexiqueTsv(makeTsv(...rows.slice().reverse()));

  assert.deepEqual(
    first.entries.map((entry) => [entry.word, entry.phon, entry.syllables, entry.frequency]),
    [
      ["beta", "bEta", 3, 20],
      ["beta", "beta", 2, 20],
      ["alpha", "alfa", 2, 10],
      ["zeta", "zeta", 2, 10],
      ["gamma", "gama", 2, 5],
    ],
  );
  assert.equal(serializeDictionary(first.entries), serializeDictionary(second.entries));
  assert.equal(serializeDictionary(first.entries).endsWith("\n"), true);
});

test("parseDemoJson valide le fichier fourni et applique les mêmes règles", () => {
  const demoPath = fileURLToPath(new URL("../data/muserhyme-demo-words.json", import.meta.url));
  return readFile(demoPath, "utf8").then((content) => {
    const result = parseDemoJson(content);
    assert.equal(result.stats.invalidRows, 0);
    assert.equal(result.entries.length, 180);
    assert.ok(findEntry(result.entries, "amour", "amuR", 2));
  });
});

test("buildDictionaryFiles utilise la démo si le TSV et le JSON sont absents", async () => {
  await withTempDir(async (dir) => {
    await writeFile(
      path.join(dir, DEMO_FILENAME),
      JSON.stringify([
        { word: "Amour", phon: "amuR", syllables: 2, frequency: 10 },
        { word: "amour", phon: "amuR", syllables: 2, frequency: 25 },
        { word: "ami", phon: "ami", syllables: 2, frequency: 8 },
        { word: "invalide", phon: "ZZ?", syllables: 2, frequency: 8 },
      ]),
      "utf8",
    );

    const outcome = await buildDictionaryFiles({ dataDir: dir });
    assert.equal(outcome.status, "built-from-demo");
    if (outcome.status !== "built-from-demo") return;
    assert.equal(outcome.source, "demo");
    assert.equal(outcome.stats.entries, 2);
    assert.equal(outcome.stats.duplicateRows, 1);
    assert.equal(outcome.stats.invalidRows, 1);

    const written = JSON.parse(await readFile(path.join(dir, DICTIONARY_FILENAME), "utf8"));
    assert.deepEqual(written, [
      { word: "amour", phon: "amuR", syllables: 2, frequency: 25 },
      { word: "ami", phon: "ami", syllables: 2, frequency: 8 },
    ]);
    const meta = JSON.parse(await readFile(path.join(dir, DICTIONARY_META_FILENAME), "utf8"));
    assert.deepEqual(meta, { source: "demo", entryCount: 2 });

    const secondOutcome = await buildDictionaryFiles({ dataDir: dir });
    assert.equal(secondOutcome.status, "skipped-existing");
  });
});

test("buildDictionaryFiles n'écrase pas le JSON existant avec la démo", async () => {
  await withTempDir(async (dir) => {
    const existing = JSON.stringify([
      { word: "deja", phon: "deZa", syllables: 2, frequency: 99 },
    ]);
    await writeFile(path.join(dir, DICTIONARY_FILENAME), existing, "utf8");
    await writeFile(
      path.join(dir, DEMO_FILENAME),
      JSON.stringify([{ word: "demo", phon: "demo", syllables: 2, frequency: 50 }]),
      "utf8",
    );

    const outcome = await buildDictionaryFiles({ dataDir: dir });
    assert.equal(outcome.status, "skipped-existing");
    assert.equal(await readFile(path.join(dir, DICTIONARY_FILENAME), "utf8"), existing);
  });
});

test("buildDictionaryFiles régénère depuis le TSV quand il est présent", async () => {
  await withTempDir(async (dir) => {
    await writeFile(
      path.join(dir, DICTIONARY_FILENAME),
      JSON.stringify([{ word: "ancien", phon: "aNsj5", syllables: 2, frequency: 99 }]),
      "utf8",
    );
    await writeFile(
      path.join(dir, DEMO_FILENAME),
      JSON.stringify([{ word: "demo", phon: "demo", syllables: 2, frequency: 50 }]),
      "utf8",
    );
    await writeFile(
      path.join(dir, "lexique.tsv"),
      makeTsv("bonjour\tb§ZuR\t2\t100", "bon\tb§\t1\t50", "bon\tb§\t1\t80"),
      "utf8",
    );

    const outcome = await buildDictionaryFiles({ dataDir: dir });
    assert.equal(outcome.status, "built-from-tsv");
    if (outcome.status !== "built-from-tsv") return;
    assert.equal(outcome.source, "lexique");
    assert.equal(outcome.stats.entries, 2);
    assert.equal(outcome.stats.duplicateRows, 1);

    const written = JSON.parse(await readFile(path.join(dir, DICTIONARY_FILENAME), "utf8"));
    assert.deepEqual(written, [
      { word: "bonjour", phon: "b§ZuR", syllables: 2, frequency: 100 },
      { word: "bon", phon: "b§", syllables: 1, frequency: 80 },
    ]);
    const meta = JSON.parse(
      await readFile(path.join(dir, DICTIONARY_META_FILENAME), "utf8"),
    ) as DictionaryMeta;
    assert.deepEqual(meta, { source: "lexique", entryCount: 2 });
  });
});

test("buildDictionaryFiles échoue proprement sans aucune source", async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(
      () => buildDictionaryFiles({ dataDir: dir }),
      (error: unknown) => {
        assert.ok(error instanceof DictionaryBuildError);
        assert.match(error.message, /Aucune source/);
        return true;
      },
    );
  });
});
