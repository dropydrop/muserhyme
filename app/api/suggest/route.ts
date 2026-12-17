import { suggestRhymes } from "../../../lib/analyzer";
import { loadDictionary } from "../../../lib/dictionary";

interface SuggestPayload {
  target: unknown;
  prefix?: unknown;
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

  const { target, prefix } = body as SuggestPayload;
  if (typeof target !== "string" || target.trim().length === 0) {
    return Response.json(
      { error: "Le champ « target » doit être un mot non vide." },
      { status: 400 },
    );
  }
  if (prefix !== undefined && typeof prefix !== "string") {
    return Response.json(
      { error: "Le champ « prefix » doit être une chaîne de caractères." },
      { status: 400 },
    );
  }

  try {
    const dictionary = await loadDictionary();
    return Response.json(
      suggestRhymes(dictionary.entries, target, prefix ?? ""),
    );
  } catch {
    return Response.json(
      { error: "Impossible de charger les suggestions pour le moment." },
      { status: 500 },
    );
  }
}
