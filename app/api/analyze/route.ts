import { analyzeText } from "../../../lib/analyzer";
import { loadDictionary } from "../../../lib/dictionary";

interface AnalyzePayload {
  text: unknown;
  includeWeakRhymes?: unknown;
  showSoundDevices?: unknown;
  includeSoundDevices?: unknown;
  includeAssonances?: unknown;
  includeAlliterations?: unknown;
  estimatedWords?: unknown;
}

const OPTIONAL_BOOLEAN_FIELDS = [
  "includeWeakRhymes",
  "showSoundDevices",
  "includeSoundDevices",
  "includeAssonances",
  "includeAlliterations",
] as const;

function parseOptionalBooleanFields(
  payload: AnalyzePayload,
): string | null {
  for (const field of OPTIONAL_BOOLEAN_FIELDS) {
    const value = payload[field];
    if (value !== undefined && typeof value !== "boolean") {
      return `Le champ « ${field} » doit être un booléen.`;
    }
  }
  return null;
}

function parseEstimatedWords(value: unknown): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    return "Le champ « estimatedWords » doit être un tableau de mots.";
  }
  const words: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) words.push(trimmed);
      continue;
    }
    if (typeof item === "object" && item !== null) {
      const word = (item as { word?: unknown }).word;
      if (typeof word === "string" && word.trim().length > 0) {
        words.push(word.trim());
        continue;
      }
    }
    return "Chaque entrée de « estimatedWords » doit être un mot non vide.";
  }
  return words;
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Le corps de la requête doit être un JSON valide." },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "Le corps de la requête est invalide." },
      { status: 400 },
    );
  }

  const payload = body as AnalyzePayload;
  const { text } = payload;
  if (typeof text !== "string") {
    return Response.json(
      { error: "Le champ « text » doit être une chaîne de caractères." },
      { status: 400 },
    );
  }
  if (text.trim().length === 0) {
    return Response.json(
      { error: "Saisissez un texte à analyser." },
      { status: 400 },
    );
  }

  const booleanError = parseOptionalBooleanFields(payload);
  if (booleanError) {
    return Response.json({ error: booleanError }, { status: 400 });
  }
  const estimatedWords = parseEstimatedWords(payload.estimatedWords);
  if (typeof estimatedWords === "string") {
    return Response.json({ error: estimatedWords }, { status: 400 });
  }

  try {
    const dictionary = await loadDictionary();
    return Response.json(
      analyzeText(dictionary.entries, text, {
        includeWeakRhymes: payload.includeWeakRhymes === true,
        showSoundDevices: payload.showSoundDevices === true,
        includeSoundDevices: payload.includeSoundDevices === true,
        includeAssonances:
          typeof payload.includeAssonances === "boolean"
            ? payload.includeAssonances
            : undefined,
        includeAlliterations:
          typeof payload.includeAlliterations === "boolean"
            ? payload.includeAlliterations
            : undefined,
        estimatedWords,
      }),
    );
  } catch {
    return Response.json(
      { error: "Impossible d’analyser le texte pour le moment." },
      { status: 500 },
    );
  }
}
