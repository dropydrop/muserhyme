import {
  findBlitzDictionaryWord,
  parseBlitzWordInput,
  validateBlitzDictionaryAnswer,
} from "../../../../lib/blitz";
import {
  checkRateLimit,
  createRateLimitResponse,
  getClientIdentifier,
  RATE_LIMITS,
} from "../../../../lib/rate-limit";

interface BlitzValidatePayload {
  target?: unknown;
  answer?: unknown;
}

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const rateLimit = checkRateLimit(
    getClientIdentifier(request),
    "/api/blitz/validate",
    RATE_LIMITS["/api/blitz/validate"],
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

  const payload = body as BlitzValidatePayload;
  const target = parseBlitzWordInput(payload.target);
  if (!target) {
    return Response.json(
      { error: "Le champ « target » doit être un mot valide." },
      { status: 400 },
    );
  }
  const answer = parseBlitzWordInput(payload.answer);
  if (!answer) {
    return Response.json(
      { error: "Le champ « answer » doit être un mot valide." },
      { status: 400 },
    );
  }

  try {
    if (!(await findBlitzDictionaryWord(target))) {
      return Response.json(
        { error: "Le mot cible est inconnu du dictionnaire." },
        { status: 400 },
      );
    }
    const validation = await validateBlitzDictionaryAnswer(target, answer);
    return Response.json(validation);
  } catch {
    return Response.json(
      { error: "Impossible de valider le mot pour le moment." },
      { status: 500 },
    );
  }
}
