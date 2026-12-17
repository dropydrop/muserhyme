import { analyzeText } from "../../../lib/analyzer";
import { loadDictionary } from "../../../lib/dictionary";

interface AnalyzePayload {
  text: unknown;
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

  const { text } = body as AnalyzePayload;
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

  try {
    const dictionary = await loadDictionary();
    return Response.json(analyzeText(dictionary.entries, text));
  } catch {
    return Response.json(
      { error: "Impossible d’analyser le texte pour le moment." },
      { status: 500 },
    );
  }
}
