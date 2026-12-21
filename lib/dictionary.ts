import { readFile } from "node:fs/promises";
import path from "node:path";
import { isValidPhonemeSequence } from "./phonetics";
import type { DictionaryEntry, DictionaryMeta, DictionarySource, LoadedDictionary } from "./types";

export const DICTIONARY_FILENAME = "muserhyme-dictionary.json";
export const DICTIONARY_META_FILENAME = "muserhyme-dictionary.meta.json";
export const DEMO_FILENAME = "muserhyme-demo-words.json";

function isDictionaryEntry(value: unknown): value is DictionaryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.word === "string" &&
    entry.word.trim().length > 0 &&
    typeof entry.phon === "string" &&
    isValidPhonemeSequence(entry.phon) &&
    typeof entry.syllables === "number" &&
    Number.isInteger(entry.syllables) &&
    entry.syllables >= 1 &&
    typeof entry.frequency === "number" &&
    Number.isFinite(entry.frequency) &&
    entry.frequency >= 0 &&
    (entry.cgram === undefined ||
      entry.cgram === null ||
      typeof entry.cgram === "string") &&
    (entry.lemme === undefined ||
      entry.lemme === null ||
      typeof entry.lemme === "string")
  );
}

async function readDictionaryEntries(filePath: string): Promise<DictionaryEntry[]> {
  const content = await readFile(filePath, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new Error(`JSON invalide dans ${filePath}`, { cause: error });
  }
  if (!Array.isArray(parsed)) {
    throw new Error(`Le fichier ${filePath} doit contenir un tableau d'entrées`);
  }
  if (parsed.length === 0) {
    throw new Error(`Le fichier ${filePath} ne contient aucune entrée`);
  }
  const entries: DictionaryEntry[] = [];
  for (let index = 0; index < parsed.length; index++) {
    const value = parsed[index];
    if (!isDictionaryEntry(value)) {
      console.warn(
        `Entrée invalide ignorée à l'index ${index} dans ${filePath}.`,
      );
      continue;
    }
    const loaded: DictionaryEntry = {
      word: value.word,
      phon: value.phon,
      syllables: value.syllables,
      frequency: value.frequency,
    };
    if (value.cgram !== undefined) loaded.cgram = value.cgram;
    if (value.lemme !== undefined) loaded.lemme = value.lemme;
    entries.push(loaded);
  }
  if (entries.length === 0) {
    throw new Error(`Le fichier ${filePath} ne contient aucune entrée valide`);
  }
  return entries;
}

async function readMetaSource(metaPath: string): Promise<DictionarySource | null> {
  try {
    const content = await readFile(metaPath, "utf8");
    const parsed: unknown = JSON.parse(content);
    if (typeof parsed === "object" && parsed !== null) {
      const source = (parsed as Partial<DictionaryMeta>).source;
      if (source === "lexique" || source === "demo") return source;
    }
  } catch {
    return null;
  }
  return null;
}

export async function loadDictionaryFrom(dataDir: string): Promise<LoadedDictionary> {
  const dictionaryPath = path.join(dataDir, DICTIONARY_FILENAME);
  const metaPath = path.join(dataDir, DICTIONARY_META_FILENAME);
  const demoPath = path.join(dataDir, DEMO_FILENAME);

  try {
    const entries = await readDictionaryEntries(dictionaryPath);
    const metaSource = await readMetaSource(metaPath);
    return { entries, source: metaSource ?? "lexique" };
  } catch (error) {
    console.warn(
      "Dictionnaire complet absent ou illisible : utilisation du dictionnaire de démonstration.",
      error,
    );
  }

  try {
    const entries = await readDictionaryEntries(demoPath);
    return { entries, source: "demo" };
  } catch (demoError) {
    throw new Error(
      "Impossible de charger le dictionnaire : le JSON complet et le dictionnaire de démonstration sont absents ou invalides.",
      { cause: demoError },
    );
  }
}

let defaultDictionaryPromise: Promise<LoadedDictionary> | null = null;

export function loadDictionary(): Promise<LoadedDictionary> {
  if (!defaultDictionaryPromise) {
    defaultDictionaryPromise = loadDictionaryFrom(path.join(process.cwd(), "data")).catch(
      (error: unknown) => {
        defaultDictionaryPromise = null;
        throw error;
      },
    );
  }
  return defaultDictionaryPromise;
}
