import { loadDictionary } from "../../../../lib/dictionary";
import {
  drawFreestyleFirst,
  drawFreestyleSecond,
  getFreestyleCandidates,
} from "../../../../lib/freestyle";

interface FreestylePayload {
  context?: unknown;
  firstWord?: unknown;
}

export const runtime = "nodejs";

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

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json(
      { error: "Le corps de la requête est invalide." },
      { status: 400 },
    );
  }

  const { context, firstWord } = body as FreestylePayload;
  if (context !== "first" && context !== "second") {
    return Response.json(
      { error: "Le champ « context » doit valoir « first » ou « second »." },
      { status: 400 },
    );
  }

  let normalizedFirstWord: string | null = null;
  if (context === "second") {
    if (typeof firstWord !== "string" || firstWord.trim().length === 0) {
      return Response.json(
        {
          error:
            "Le champ « firstWord » doit être un mot non vide pour un tirage « second ».",
        },
        { status: 400 },
      );
    }
    normalizedFirstWord = firstWord.trim();
  }

  try {
    const dictionary = await loadDictionary();
    if (getFreestyleCandidates(dictionary.entries).length === 0) {
      return Response.json(
        { error: "Aucun mot éligible n’est disponible pour le freestyle." },
        { status: 500 },
      );
    }

    const draw =
      context === "first"
        ? drawFreestyleFirst(dictionary.entries)
        : drawFreestyleSecond(dictionary.entries, normalizedFirstWord ?? "");
    if (!draw) {
      return Response.json(
        {
          error:
            "Le champ « firstWord » doit correspondre à un mot éligible du dictionnaire.",
        },
        { status: 400 },
      );
    }
    return Response.json(draw);
  } catch {
    return Response.json(
      { error: "Impossible de tirer un mot pour le moment." },
      { status: 500 },
    );
  }
}
