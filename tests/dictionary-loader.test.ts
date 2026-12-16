import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  DICTIONARY_FILENAME,
  DICTIONARY_META_FILENAME,
  DEMO_FILENAME,
  loadDictionaryFrom,
} from "../lib/dictionary";
import type { DictionaryEntry } from "../lib/types";

const COMPLETE_ENTRIES: DictionaryEntry[] = [
  { word: "bonjour", phon: "b§ZuR", syllables: 2, frequency: 100 },
];

const DEMO_ENTRIES: DictionaryEntry[] = [
  { word: "amour", phon: "amuR", syllables: 2, frequency: 25 },
];

async function withTempDir(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "muserhyme-loader-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("loadDictionaryFrom priorise le JSON complet et indique la source lexique", async () => {
  await withTempDir(async (dir) => {
    await writeFile(path.join(dir, DICTIONARY_FILENAME), JSON.stringify(COMPLETE_ENTRIES), "utf8");
    await writeFile(
      path.join(dir, DICTIONARY_META_FILENAME),
      JSON.stringify({ source: "lexique", entryCount: 1 }),
      "utf8",
    );
    await writeFile(path.join(dir, DEMO_FILENAME), JSON.stringify(DEMO_ENTRIES), "utf8");

    const dictionary = await loadDictionaryFrom(dir);
    assert.equal(dictionary.source, "lexique");
    assert.deepEqual(dictionary.entries, COMPLETE_ENTRIES);
  });
});

test("loadDictionaryFrom suppose lexique pour un JSON complet sans métadonnées", async () => {
  await withTempDir(async (dir) => {
    await writeFile(path.join(dir, DICTIONARY_FILENAME), JSON.stringify(COMPLETE_ENTRIES), "utf8");
    const dictionary = await loadDictionaryFrom(dir);
    assert.equal(dictionary.source, "lexique");
  });
});

test("loadDictionaryFrom signale la source demo si le JSON a été généré depuis la démo", async () => {
  await withTempDir(async (dir) => {
    await writeFile(path.join(dir, DICTIONARY_FILENAME), JSON.stringify(DEMO_ENTRIES), "utf8");
    await writeFile(
      path.join(dir, DICTIONARY_META_FILENAME),
      JSON.stringify({ source: "demo", entryCount: 1 }),
      "utf8",
    );

    const dictionary = await loadDictionaryFrom(dir);
    assert.equal(dictionary.source, "demo");
    assert.deepEqual(dictionary.entries, DEMO_ENTRIES);
  });
});

test("loadDictionaryFrom utilise la démo si le JSON complet est absent ou illisible", async () => {
  await withTempDir(async (dir) => {
    await writeFile(path.join(dir, DEMO_FILENAME), JSON.stringify(DEMO_ENTRIES), "utf8");

    const withoutComplete = await loadDictionaryFrom(dir);
    assert.equal(withoutComplete.source, "demo");
    assert.deepEqual(withoutComplete.entries, DEMO_ENTRIES);

    await writeFile(path.join(dir, DICTIONARY_FILENAME), "{ pas du json", "utf8");
    const withCorruptedComplete = await loadDictionaryFrom(dir);
    assert.equal(withCorruptedComplete.source, "demo");
    assert.deepEqual(withCorruptedComplete.entries, DEMO_ENTRIES);
  });
});

test("loadDictionaryFrom rejette les entrées invalides du JSON complet puis bascule sur la démo", async () => {
  await withTempDir(async (dir) => {
    await writeFile(
      path.join(dir, DICTIONARY_FILENAME),
      JSON.stringify([{ word: "bonjour", phon: "b§ZuR", syllables: 0, frequency: 100 }]),
      "utf8",
    );
    await writeFile(path.join(dir, DEMO_FILENAME), JSON.stringify(DEMO_ENTRIES), "utf8");

    const dictionary = await loadDictionaryFrom(dir);
    assert.equal(dictionary.source, "demo");
  });
});

test("loadDictionaryFrom échoue clairement si aucun dictionnaire n'est lisible", async () => {
  await withTempDir(async (dir) => {
    await assert.rejects(
      () => loadDictionaryFrom(dir),
      /Impossible de charger le dictionnaire/,
    );
  });
});
