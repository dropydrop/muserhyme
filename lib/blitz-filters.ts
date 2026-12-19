import {
  FREESTYLE_MAX_SYLLABLES,
  FREESTYLE_MAX_WORD_LENGTH,
  FREESTYLE_MIN_SYLLABLES,
  isFreestyleFunctionWord,
} from "./freestyle";
import { normalizeWord } from "./normalize";
import { getRhymeKey } from "./rhyme-engine";
import type { DictionaryEntry } from "./types";

export const BLITZ_MIN_FREQUENCY = 10;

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

export function filterByBlitzFrequency(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  return entries.filter((entry) => entry.frequency >= BLITZ_MIN_FREQUENCY);
}

export function excludeConjugatedForms(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  return entries.filter((entry) => !isExcludedConjugatedForm(entry.word));
}

export function deduplicateHomophones(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  const byPhon = new Map<string, DictionaryEntry>();
  for (const entry of entries) {
    const current = byPhon.get(entry.phon);
    if (
      !current ||
      entry.frequency > current.frequency ||
      (entry.frequency === current.frequency && entry.word < current.word)
    ) {
      byPhon.set(entry.phon, entry);
    }
  }
  return [...byPhon.values()];
}

function hasBlitzTargetShape(entry: DictionaryEntry): boolean {
  if (
    entry.syllables < FREESTYLE_MIN_SYLLABLES ||
    entry.syllables > FREESTYLE_MAX_SYLLABLES
  ) {
    return false;
  }
  if (entry.word.length === 0 || entry.word.length > FREESTYLE_MAX_WORD_LENGTH) {
    return false;
  }
  if (isFreestyleFunctionWord(entry.word)) return false;
  if (entry.phon.trim().length === 0) return false;
  return getRhymeKey(entry.phon) !== null;
}

export function buildBlitzPool(
  entries: readonly DictionaryEntry[],
): readonly DictionaryEntry[] {
  const frequent = filterByBlitzFrequency(entries);
  const withoutConjugated = excludeConjugatedForms(frequent);
  const withoutHomophones = deduplicateHomophones(withoutConjugated);
  return withoutHomophones.filter(hasBlitzTargetShape);
}
