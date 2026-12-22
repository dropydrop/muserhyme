import {
  drawFreestyleFirst,
  drawFreestyleSecond,
  findFreestyleWord,
} from "../../../../lib/freestyle";
import { getFreestyleDictionaryPool } from "../../../../lib/freestyle-pool";
import {
  checkRateLimit,
  createRateLimitResponse,
  getClientIdentifier,
  RATE_LIMITS,
} from "../../../../lib/rate-limit";

const MAX_USED_WORDS = 10_000;
const MAX_USED_WORD_LENGTH = 64;
const MAX_FIRST_WORD_LENGTH = 64;

interface FreestylePayload {
  context?: unknown;
  firstWord?: unknown;
  usedWords?: unknown;
}

export const runtime = "nodejs";

function parseUsedWords(value: unknown): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    return "Le champ « usedWords » doit être un tableau de chaînes.";
  }
  if (value.length > MAX_USED_WORDS) {
    return `Le champ « usedWords » dépasse la limite de ${MAX_USED_WORDS} éléments.`;
  }
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      return "Le champ « usedWords » doit contenir uniquement des chaînes.";
    }
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length > MAX_USED_WORD_LENGTH) {
      return "Le champ « usedWords » contient une chaîne vide ou trop longue.";
    }
    result.push(trimmed);
  }
  return result;
}

export async function POST(request: Request): Promise<Response> {
  const rateLimit = checkRateLimit(
    getClientIdentifier(request),
    "/api/freestyle/next",
    RATE_LIMITS["/api/freestyle/next"],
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

  const { context, firstWord, usedWords: rawUsedWords } =
    body as FreestylePayload;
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
    if (normalizedFirstWord.length > MAX_FIRST_WORD_LENGTH) {
      return Response.json(
        {
          error: `Le champ « firstWord » dépasse la limite de ${MAX_FIRST_WORD_LENGTH} caractères.`,
        },
        { status: 400 },
      );
    }
  }

  const usedWords = parseUsedWords(rawUsedWords);
  if (typeof usedWords === "string") {
    return Response.json({ error: usedWords }, { status: 400 });
  }

  try {
    const pool = await getFreestyleDictionaryPool();

    const draw =
      context === "first"
        ? drawFreestyleFirst(pool, Math.random, usedWords)
        : drawFreestyleSecond(
            pool,
            normalizedFirstWord ?? "",
            Math.random,
            usedWords,
          );
    if (!draw) {
      if (
        context === "second" &&
        findFreestyleWord(pool, normalizedFirstWord ?? "") === null
      ) {
        return Response.json(
          {
            error:
              "Le champ « firstWord » doit correspondre à un mot éligible du pool freestyle.",
          },
          { status: 400 },
        );
      }
      return Response.json(
        {
          error:
            "Le pool Freestyle est épuisé : aucune paire rimante n’est disponible.",
          code: "freestyle_pool_empty",
        },
        { status: 409 },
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
