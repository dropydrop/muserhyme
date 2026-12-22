import { drawBlitzDictionaryTarget } from "../../../../lib/blitz";
import {
  BLITZ_MAX_RICHNESS,
  isValidBlitzMinRichness,
  type BlitzLevelNumber,
} from "../../../../lib/blitz-session";
import {
  checkRateLimit,
  createRateLimitResponse,
  getClientIdentifier,
  RATE_LIMITS,
} from "../../../../lib/rate-limit";

const MAX_USED_TARGET_WORDS = 10_000;
const MAX_USED_RHYME_KEYS = 5_000;
const MAX_USED_WORD_LENGTH = 64;
const MAX_USED_KEY_LENGTH = 64;

interface BlitzWordPayload {
  minRichness?: unknown;
  level?: unknown;
  usedTargetWords?: unknown;
  usedRhymeKeys?: unknown;
}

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

function parseStringList(
  value: unknown,
  label: string,
  maxItems: number,
  maxLength: number,
): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    return `Le champ « ${label} » doit être un tableau de chaînes.`;
  }
  if (value.length > maxItems) {
    return `Le champ « ${label} » dépasse la limite de ${maxItems} éléments.`;
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return `Le champ « ${label} » doit contenir uniquement des chaînes.`;
    }
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > maxLength) {
      return `Le champ « ${label} » contient une chaîne vide ou trop longue.`;
    }
    result.push(trimmed);
  }
  return result;
}

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const rateLimit = checkRateLimit(
    getClientIdentifier(request),
    "/api/blitz/word",
    RATE_LIMITS["/api/blitz/word"],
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

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return Response.json(
      { error: "Le corps de la requête est invalide." },
      { status: 400 },
    );
  }

  const payload = body as BlitzWordPayload;
  const minRichness = parseMinRichness(payload);
  if (typeof minRichness === "string") {
    return Response.json({ error: minRichness }, { status: 400 });
  }

  const usedTargetWords = parseStringList(
    payload.usedTargetWords,
    "usedTargetWords",
    MAX_USED_TARGET_WORDS,
    MAX_USED_WORD_LENGTH,
  );
  if (typeof usedTargetWords === "string") {
    return Response.json({ error: usedTargetWords }, { status: 400 });
  }

  const usedRhymeKeys = parseStringList(
    payload.usedRhymeKeys,
    "usedRhymeKeys",
    MAX_USED_RHYME_KEYS,
    MAX_USED_KEY_LENGTH,
  );
  if (typeof usedRhymeKeys === "string") {
    return Response.json({ error: usedRhymeKeys }, { status: 400 });
  }

  try {
    const target = await drawBlitzDictionaryTarget(
      minRichness,
      Math.random,
      { usedTargetWords, usedRhymeKeys },
    );
    if (!target) {
      return Response.json(
        {
          error:
            "Le pool Blitz est épuisé : aucun nouveau mot cible n’est disponible.",
          code: "blitz_pool_empty",
        },
        { status: 409 },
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
