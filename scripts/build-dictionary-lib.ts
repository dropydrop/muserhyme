import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DICTIONARY_FILENAME,
  DICTIONARY_META_FILENAME,
  DEMO_FILENAME,
} from "../lib/dictionary";
import { normalizeWord } from "../lib/normalize";
import { isValidPhonemeSequence } from "../lib/phonetics";
import type { DictionaryEntry, DictionaryMeta, DictionarySource } from "../lib/types";

export const LEXIQUE_TSV_FILENAME = "lexique.tsv";
export const LEXIQUE_REQUIRED_COLUMNS = ["ortho", "phon", "nbsyll", "freqlemfilms2"] as const;
export const MIN_FREQUENCY = 0.5;
export const MAX_WORD_LENGTH = 16;
export const MIN_SYLLABLES = 1;
export const MAX_SYLLABLES = 5;

export interface BuildStats {
  totalRows: number;
  invalidRows: number;
  filteredRows: number;
  duplicateRows: number;
  entries: number;
}

export interface BuildResult {
  entries: DictionaryEntry[];
  stats: BuildStats;
}

export interface BuildDictionaryOptions {
  dataDir: string;
}

export type BuildDictionaryOutcome =
  | {
      status: "built-from-tsv";
      source: "lexique";
      stats: BuildStats;
      outputPath: string;
      metaPath: string;
    }
  | {
      status: "built-from-demo";
      source: "demo";
      stats: BuildStats;
      outputPath: string;
      metaPath: string;
    }
  | {
      status: "skipped-existing";
      outputPath: string;
      metaPath: string;
    };

export class DictionaryBuildError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "DictionaryBuildError";
  }
}

function parseStrictNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

function parseOptionalText(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.normalize("NFC") : null;
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function shouldReplaceDuplicate(
  existing: DictionaryEntry,
  candidate: DictionaryEntry,
): boolean {
  if (candidate.frequency !== existing.frequency) {
    return candidate.frequency > existing.frequency;
  }
  const existingHasCgram = existing.cgram ? 1 : 0;
  const candidateHasCgram = candidate.cgram ? 1 : 0;
  if (existingHasCgram !== candidateHasCgram) {
    return candidateHasCgram > existingHasCgram;
  }
  return (
    compareStrings(
      `${candidate.cgram ?? ""}\u0000${candidate.lemme ?? ""}`,
      `${existing.cgram ?? ""}\u0000${existing.lemme ?? ""}`,
    ) < 0
  );
}

function compareEntries(a: DictionaryEntry, b: DictionaryEntry): number {
  if (a.frequency !== b.frequency) return b.frequency - a.frequency;
  const wordComparison = compareStrings(a.word, b.word);
  if (wordComparison !== 0) return wordComparison;
  const phonComparison = compareStrings(a.phon, b.phon);
  if (phonComparison !== 0) return phonComparison;
  return a.syllables - b.syllables;
}

function finalizeEntries(
  candidates: DictionaryEntry[],
  stats: Pick<BuildStats, "totalRows" | "invalidRows" | "filteredRows">,
): BuildResult {
  const byStrictKey = new Map<string, DictionaryEntry>();
  let duplicateRows = 0;

  for (const candidate of candidates) {
    const key = `${candidate.word}\u0000${candidate.phon}\u0000${candidate.syllables}\u0000${candidate.cgram ?? ""}`;
    const existing = byStrictKey.get(key);
    if (existing) {
      duplicateRows += 1;
      if (shouldReplaceDuplicate(existing, candidate)) {
        byStrictKey.set(key, { ...candidate });
      }
    } else {
      byStrictKey.set(key, { ...candidate });
    }
  }

  const entries = [...byStrictKey.values()].sort(compareEntries);
  return {
    entries,
    stats: {
      ...stats,
      duplicateRows,
      entries: entries.length,
    },
  };
}

function passesFilters(entry: DictionaryEntry): boolean {
  if (entry.frequency < MIN_FREQUENCY) return false;
  if (Array.from(entry.word).length > MAX_WORD_LENGTH) return false;
  if (entry.syllables < MIN_SYLLABLES || entry.syllables > MAX_SYLLABLES) return false;
  return true;
}

export function parseLexiqueTsv(content: string): BuildResult {
  const lines = content.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const headerIndex = lines.findIndex((line) => line.trim().length > 0);
  if (headerIndex === -1) {
    throw new DictionaryBuildError("Le TSV Lexique est vide.");
  }

  const header = lines[headerIndex].split("\t").map((column) => column.trim());
  const columnPositions = new Map<string, number>();
  header.forEach((column, index) => {
    if (!columnPositions.has(column)) columnPositions.set(column, index);
  });

  const missingColumns = LEXIQUE_REQUIRED_COLUMNS.filter(
    (column) => !columnPositions.has(column),
  );
  if (missingColumns.length > 0) {
    throw new DictionaryBuildError(
      `Colonnes manquantes dans le TSV Lexique : ${missingColumns.join(", ")}`,
    );
  }

  const orthoIndex = columnPositions.get("ortho")!;
  const phonIndex = columnPositions.get("phon")!;
  const syllablesIndex = columnPositions.get("nbsyll")!;
  const frequencyIndex = columnPositions.get("freqlemfilms2")!;
  const cgramIndex = columnPositions.get("cgram");
  const lemmeIndex = columnPositions.get("lemme");

  const candidates: DictionaryEntry[] = [];
  let totalRows = 0;
  let invalidRows = 0;
  let filteredRows = 0;

  for (let lineIndex = headerIndex + 1; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (line.trim().length === 0) continue;

    totalRows += 1;
    const cells = line.split("\t");
    const orthoRaw = cells[orthoIndex];
    const phonRaw = cells[phonIndex];
    const syllablesRaw = cells[syllablesIndex];
    const frequencyRaw = cells[frequencyIndex];

    if (
      orthoRaw === undefined ||
      phonRaw === undefined ||
      syllablesRaw === undefined ||
      frequencyRaw === undefined
    ) {
      invalidRows += 1;
      continue;
    }

    const word = normalizeWord(orthoRaw);
    const phon = phonRaw.trim().normalize("NFC");
    const syllables = parseStrictNumber(syllablesRaw);
    const frequency = parseStrictNumber(frequencyRaw);

    if (
      word.length === 0 ||
      phon.length === 0 ||
      !isValidPhonemeSequence(phon) ||
      syllables === null ||
      !Number.isInteger(syllables) ||
      frequency === null
    ) {
      invalidRows += 1;
      continue;
    }

    const cgram =
      cgramIndex === undefined ? null : parseOptionalText(cells[cgramIndex]);
    const lemme =
      lemmeIndex === undefined ? null : parseOptionalText(cells[lemmeIndex]);
    const entry: DictionaryEntry = {
      word,
      phon,
      syllables,
      frequency,
      cgram,
      lemme,
    };
    if (!passesFilters(entry)) {
      filteredRows += 1;
      continue;
    }
    candidates.push(entry);
  }

  return finalizeEntries(candidates, { totalRows, invalidRows, filteredRows });
}

export function parseDemoJson(content: string): BuildResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new DictionaryBuildError("Le fichier de démonstration n'est pas un JSON valide.", {
      cause: error,
    });
  }
  if (!Array.isArray(parsed)) {
    throw new DictionaryBuildError(
      "Le fichier de démonstration doit contenir un tableau d'entrées.",
    );
  }

  const candidates: DictionaryEntry[] = [];
  let totalRows = 0;
  let invalidRows = 0;
  let filteredRows = 0;

  for (const rawEntry of parsed) {
    totalRows += 1;
    if (typeof rawEntry !== "object" || rawEntry === null) {
      invalidRows += 1;
      continue;
    }
    const record = rawEntry as Record<string, unknown>;
    if (
      typeof record.word !== "string" ||
      typeof record.phon !== "string" ||
      typeof record.syllables !== "number" ||
      typeof record.frequency !== "number"
    ) {
      invalidRows += 1;
      continue;
    }

    const rawCgram = record.cgram;
    const rawLemme = record.lemme;
    if (
      (rawCgram !== undefined &&
        rawCgram !== null &&
        typeof rawCgram !== "string") ||
      (rawLemme !== undefined &&
        rawLemme !== null &&
        typeof rawLemme !== "string")
    ) {
      invalidRows += 1;
      continue;
    }

    const word = normalizeWord(record.word);
    const phon = record.phon.trim().normalize("NFC");
    const syllables = record.syllables;
    const frequency = record.frequency;

    if (
      word.length === 0 ||
      phon.length === 0 ||
      !isValidPhonemeSequence(phon) ||
      !Number.isInteger(syllables) ||
      !Number.isFinite(frequency)
    ) {
      invalidRows += 1;
      continue;
    }

    const cgram =
      typeof rawCgram === "string" ? parseOptionalText(rawCgram) : null;
    const lemme =
      typeof rawLemme === "string" ? parseOptionalText(rawLemme) : null;
    const entry: DictionaryEntry = {
      word,
      phon,
      syllables,
      frequency,
      cgram,
      lemme,
    };
    if (!passesFilters(entry)) {
      filteredRows += 1;
      continue;
    }
    candidates.push(entry);
  }

  return finalizeEntries(candidates, { totalRows, invalidRows, filteredRows });
}

export function serializeDictionary(entries: DictionaryEntry[]): string {
  return `${JSON.stringify(entries)}\n`;
}

export function serializeMeta(meta: DictionaryMeta): string {
  return `${JSON.stringify(meta)}\n`;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function warnMissingCgram(
  entries: readonly DictionaryEntry[],
  sourceLabel: string,
): void {
  const missing = entries.filter((entry) => !entry.cgram).length;
  if (missing > 0) {
    console.warn(
      `${missing} entrée(s) sans cgram dans ${sourceLabel}.`,
    );
  }
}

async function warnMissingCgramInExistingFile(
  filePath: string,
): Promise<void> {
  try {
    const content = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(content);
    if (!Array.isArray(parsed)) return;
    const missing = parsed.filter(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        !(entry as { cgram?: unknown }).cgram,
    ).length;
    if (missing > 0) {
      console.warn(`${missing} entrée(s) sans cgram dans ${filePath}.`);
    }
  } catch {
    // Le dictionnaire existant est laissé intact ; l'absence de lecture n'est pas bloquante.
  }
}

async function writeOutputs(
  dataDir: string,
  entries: DictionaryEntry[],
  source: DictionarySource,
): Promise<{ outputPath: string; metaPath: string }> {
  const outputPath = path.join(dataDir, DICTIONARY_FILENAME);
  const metaPath = path.join(dataDir, DICTIONARY_META_FILENAME);
  warnMissingCgram(entries, outputPath);
  const meta: DictionaryMeta = { source, entryCount: entries.length };
  await mkdir(dataDir, { recursive: true });
  await writeFile(outputPath, serializeDictionary(entries), "utf8");
  await writeFile(metaPath, serializeMeta(meta), "utf8");
  return { outputPath, metaPath };
}

export async function buildDictionaryFiles({
  dataDir,
}: BuildDictionaryOptions): Promise<BuildDictionaryOutcome> {
  const tsvPath = path.join(dataDir, LEXIQUE_TSV_FILENAME);
  const dictionaryPath = path.join(dataDir, DICTIONARY_FILENAME);
  const demoPath = path.join(dataDir, DEMO_FILENAME);

  if (await fileExists(tsvPath)) {
    const tsvContent = await readFile(tsvPath, "utf8");
    const result = parseLexiqueTsv(tsvContent);
    const { outputPath, metaPath } = await writeOutputs(dataDir, result.entries, "lexique");
    return { status: "built-from-tsv", source: "lexique", stats: result.stats, outputPath, metaPath };
  }

  if (await fileExists(dictionaryPath)) {
    await warnMissingCgramInExistingFile(dictionaryPath);
    return {
      status: "skipped-existing",
      outputPath: dictionaryPath,
      metaPath: path.join(dataDir, DICTIONARY_META_FILENAME),
    };
  }

  if (await fileExists(demoPath)) {
    const demoContent = await readFile(demoPath, "utf8");
    const result = parseDemoJson(demoContent);
    const { outputPath, metaPath } = await writeOutputs(dataDir, result.entries, "demo");
    return { status: "built-from-demo", source: "demo", stats: result.stats, outputPath, metaPath };
  }

  throw new DictionaryBuildError(
    "Aucune source de données trouvée : placez data/lexique.tsv ou fournissez le dictionnaire de démonstration.",
  );
}
