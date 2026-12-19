export interface DictionaryEntry {
  word: string;
  phon: string;
  syllables: number;
  frequency: number;
  cgram?: string | null;
  lemme?: string | null;
}

export type DictionarySource = "lexique" | "demo";

export interface LoadedDictionary {
  entries: DictionaryEntry[];
  source: DictionarySource;
}

export interface DictionaryMeta {
  source: DictionarySource;
  entryCount: number;
}
