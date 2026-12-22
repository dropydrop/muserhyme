import { suggestRhymes } from "../../../lib/analyzer";
import { loadDictionary } from "../../../lib/dictionary";
import {
  checkRateLimit,
  createRateLimitResponse,
  getClientIdentifier,
  RATE_LIMITS,
} from "../../../lib/rate-limit";

interface SuggestPayload {
  target: unknown;
  prefix?: unknown;
}

const MAX_SUGGEST_FIELD_LENGTH = 64;

export async function POST(request: Request): Promise<Response> {
  const rateLimit = checkRateLimit(
    getClientIdentifier(request),
    "/api/suggest",
    RATE_LIMITS["/api/suggest"],
  );
  if (!rateLimit.allowed) {
    return createRateLimitResponse(rateLimit);
  }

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
  if (target.trim().length > MAX_SUGGEST_FIELD_LENGTH) {
    return Response.json(
      {
        error: `Le champ « target » dépasse la limite de ${MAX_SUGGEST_FIELD_LENGTH} caractères.`,
      },
      { status: 400 },
    );
  }
  if (prefix !== undefined && typeof prefix !== "string") {
    return Response.json(
      { error: "Le champ « prefix » doit être une chaîne de caractères." },
      { status: 400 },
    );
  }
  if (typeof prefix === "string" && prefix.length > MAX_SUGGEST_FIELD_LENGTH) {
    return Response.json(
      {
        error: `Le champ « prefix » dépasse la limite de ${MAX_SUGGEST_FIELD_LENGTH} caractères.`,
      },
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
