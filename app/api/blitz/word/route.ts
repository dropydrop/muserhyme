import { drawBlitzTarget } from "../../../../lib/blitz";
import { loadDictionary } from "../../../../lib/dictionary";
import {
  BLITZ_MAX_RICHNESS,
  isValidBlitzMinRichness,
  type BlitzLevelNumber,
} from "../../../../lib/blitz-session";

interface BlitzWordPayload {
  minRichness?: unknown;
  level?: unknown;
}

export const runtime = "nodejs";

function parseMinRichness(
  payload: BlitzWordPayload,
): BlitzLevelNumber | string {
  const hasMinRichness = payload.minRichness !== undefined;
  const hasLevel = payload.level !== undefined;
  if (!hasMinRichness && !hasLevel) {
    return "Le champ « minRichness » (ou « level ») est requis.";
  }
  if (hasMinRichness && !isValidBlitzMinRichness(payload.minRichness)) {
    return `Le champ « minRichness » doit être un entier entre 1 et ${BLITZ_MAX_RICHNESS}.`;
  }
  if (hasLevel && !isValidBlitzMinRichness(payload.level)) {
    return `Le champ « level » doit être un entier entre 1 et ${BLITZ_MAX_RICHNESS}.`;
  }
  if (
    hasMinRichness &&
    hasLevel &&
    payload.minRichness !== payload.level
  ) {
    return "Les champs « minRichness » et « level » doivent être identiques.";
  }
  return (hasMinRichness ? payload.minRichness : payload.level) as BlitzLevelNumber;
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

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json(
      { error: "Le corps de la requête est invalide." },
      { status: 400 },
    );
  }

  const minRichness = parseMinRichness(body as BlitzWordPayload);
  if (typeof minRichness === "string") {
    return Response.json({ error: minRichness }, { status: 400 });
  }

  try {
    const dictionary = await loadDictionary();
    const target = drawBlitzTarget(dictionary.entries, minRichness);
    if (!target) {
      return Response.json(
        {
          error:
            "Aucun mot cible avec une rime disponible n’est trouvé pour ce niveau.",
        },
        { status: 500 },
      );
    }
    return Response.json(target);
  } catch {
    return Response.json(
      { error: "Impossible de tirer un mot cible pour le moment." },
      { status: 500 },
    );
  }
}
