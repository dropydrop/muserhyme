import { normalizeWord } from "./normalize";
import type { DictionaryEntry } from "./types";

export const VERB_CGRAMS: ReadonlySet<string> = new Set(["VER", "VERB", "AUX"]);

const CONJUGATED_ENDINGS = [
  "erions",
  "eriez",
  "eraient",
  "erons",
  "eront",
  "erai",
  "erais",
  "erait",
  "erez",
  "era",
  "rai",
  "irions",
  "iriez",
  "iraient",
  "irons",
  "iront",
  "irai",
  "irais",
  "irait",
  "irez",
  "ira",
  "âmes",
  "âtes",
  "èrent",
  "îmes",
  "îtes",
  "irent",
  "ais",
  "ait",
  "aient",
  "ons",
  "ez",
  "as",
  "a",
  "ai",
  "es",
  "ent",
  "is",
  "it",
  "e",
];

const COMMON_NON_VERB_WORDS = new Set([
  "abeille",
  "accident",
  "amour",
  "appartement",
  "arbre",
  "argent",
  "avis",
  "bagage",
  "balai",
  "barque",
  "base",
  "bâtiment",
  "belle",
  "bouteille",
  "bras",
  "braque",
  "brique",
  "cage",
  "cas",
  "casque",
  "centrale",
  "chaise",
  "chambre",
  "chat",
  "chas",
  "chimique",
  "chose",
  "classique",
  "classe",
  "comique",
  "compliment",
  "content",
  "continent",
  "cuisine",
  "culturelle",
  "dent",
  "délai",
  "disque",
  "document",
  "économique",
  "élément",
  "enfant",
  "environnement",
  "essai",
  "étoile",
  "événement",
  "famille",
  "fenêtre",
  "fille",
  "finale",
  "forme",
  "fromage",
  "gai",
  "générale",
  "gouvernement",
  "grève",
  "guerre",
  "héritage",
  "historique",
  "image",
  "initiale",
  "instrument",
  "internationale",
  "langage",
  "lai",
  "lettre",
  "lit",
  "livre",
  "locale",
  "logique",
  "magique",
  "mai",
  "maire",
  "maison",
  "mariage",
  "marque",
  "masque",
  "matérielle",
  "mécanique",
  "ménage",
  "mer",
  "mère",
  "mètre",
  "miracle",
  "moment",
  "mondiale",
  "mouvement",
  "musique",
  "nationale",
  "naturelle",
  "neige",
  "nez",
  "normale",
  "nouvelle",
  "nuage",
  "officielle",
  "orage",
  "oreille",
  "page",
  "parent",
  "pas",
  "paysage",
  "personnelle",
  "peuple",
  "physique",
  "pierre",
  "plage",
  "politique",
  "porte",
  "pratique",
  "présent",
  "principale",
  "professionnelle",
  "publique",
  "quai",
  "réelle",
  "régionale",
  "repas",
  "rêve",
  "risque",
  "romantique",
  "route",
  "sac",
  "scientifique",
  "sentiment",
  "serpent",
  "seule",
  "shah",
  "siècle",
  "sociale",
  "spectacle",
  "spéciale",
  "table",
  "tas",
  "technique",
  "temps",
  "terre",
  "théâtre",
  "toile",
  "toujours",
  "tragique",
  "trêve",
  "unique",
  "vent",
  "ver",
  "vers",
  "verre",
  "vert",
  "verte",
  "vêtement",
  "vieille",
  "ville",
  "violent",
  "visage",
  "voile",
  "voiture",
  "voyage",
  "vrai",
]);

function normalizeForFilter(word: string): string {
  return normalizeWord(word).replace(/[’‘]/g, "'");
}

export function isExcludedConjugatedForm(word: string): boolean {
  const normalized = normalizeForFilter(word);
  if (COMMON_NON_VERB_WORDS.has(normalized)) return false;
  return CONJUGATED_ENDINGS.some((ending) => normalized.endsWith(ending));
}

export function isExcludedConjugatedEntry(entry: DictionaryEntry): boolean {
  const cgram = entry.cgram?.trim();
  const lemme = entry.lemme?.trim();
  if (!cgram || !lemme) return isExcludedConjugatedForm(entry.word);
  if (VERB_CGRAMS.has(cgram)) {
    return normalizeForFilter(lemme) !== normalizeForFilter(entry.word);
  }
  return false;
}

export function filterByFrequency(
  entries: readonly DictionaryEntry[],
  minFrequency: number,
): readonly DictionaryEntry[] {
  return entries.filter((entry) => entry.frequency >= minFrequency);
}

export function excludeConjugatedForms(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  return entries.filter((entry) => !isExcludedConjugatedEntry(entry));
}

function isNoun(entry: DictionaryEntry): boolean {
  return entry.cgram?.trim() === "NOM";
}

function hasPriorityOver(
  candidate: DictionaryEntry,
  current: DictionaryEntry,
): boolean {
  const candidateIsNoun = isNoun(candidate);
  const currentIsNoun = isNoun(current);
  if (candidateIsNoun !== currentIsNoun) return candidateIsNoun;
  if (candidate.frequency !== current.frequency) {
    return candidate.frequency > current.frequency;
  }
  return candidate.word < current.word;
}

export function deduplicateHomophones(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  const byPhon = new Map<string, DictionaryEntry>();
  for (const entry of entries) {
    const current = byPhon.get(entry.phon);
    if (!current || hasPriorityOver(entry, current)) {
      byPhon.set(entry.phon, entry);
    }
  }
  return [...byPhon.values()];
}
