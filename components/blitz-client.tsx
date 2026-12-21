"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { BlitzTarget, BlitzValidation } from "../lib/blitz";
import {
  BLITZ_FEEDBACK_DURATION_MS,
  BLITZ_INITIAL_TIME_MS,
  canRecordBlitzAnswer,
  canSubmitBlitzAnswer,
  clearBlitzFeedback,
  createBlitzSession,
  getBlitzAnswerKey,
  getBlitzFeedbackClassName,
  getBlitzMinRichness,
  getBlitzRemainingMs,
  getBlitzRemainingSeconds,
  isBlitzDuplicateAnswer,
  isBlitzTimeUp,
  recordBlitzCorrect,
  recordBlitzDuplicate,
  recordBlitzWrong,
  resetBlitzTarget,
  setBlitzValidating,
  type BlitzSessionState,
} from "../lib/blitz-session";

type BlitzPhase = "loading" | "playing" | "finished";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getErrorMessage(payload: unknown, fallback: string): string {
  if (isRecord(payload)) {
    const error = payload.error;
    if (typeof error === "string" && error.trim().length > 0) return error;
  }
  return fallback;
}

function parseBlitzTarget(value: unknown): BlitzTarget {
  if (!isRecord(value)) {
    throw new Error("Réponse inattendue du serveur.");
  }
  const { word, phon, rhymeKey, syllables } = value;
  if (
    typeof word !== "string" ||
    typeof phon !== "string" ||
    typeof rhymeKey !== "string" ||
    typeof syllables !== "number" ||
    !Number.isInteger(syllables) ||
    syllables < 1 ||
    word.length === 0 ||
    phon.length === 0 ||
    rhymeKey.length === 0
  ) {
    throw new Error("Réponse inattendue du serveur.");
  }
  return { word, phon, rhymeKey, syllables };
}

function parseBlitzValidation(value: unknown): BlitzValidation {
  if (!isRecord(value)) {
    throw new Error("Réponse inattendue du serveur.");
  }
  const { exists, sameRhyme, richness } = value;
  if (
    typeof exists !== "boolean" ||
    typeof sameRhyme !== "boolean" ||
    typeof richness !== "number" ||
    !Number.isFinite(richness) ||
    richness < 0
  ) {
    throw new Error("Réponse inattendue du serveur.");
  }
  return { exists, sameRhyme, richness };
}

class BlitzPoolEmptyError extends Error {}

interface BlitzTargetRequest {
  minRichness: number;
  usedTargetWords: readonly string[];
  usedRhymeKeys: readonly string[];
}

async function requestBlitzTarget({
  minRichness,
  usedTargetWords,
  usedRhymeKeys,
}: BlitzTargetRequest): Promise<BlitzTarget> {
  let response: Response;
  try {
    response = await fetch("/api/blitz/word", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minRichness, usedTargetWords, usedRhymeKeys }),
    });
  } catch {
    throw new Error("Impossible de contacter le serveur.");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    if (
      response.status === 409 &&
      isRecord(payload) &&
      payload.code === "blitz_pool_empty"
    ) {
      throw new BlitzPoolEmptyError(
        getErrorMessage(payload, "Le pool Blitz est épuisé."),
      );
    }
    throw new Error(getErrorMessage(payload, "Impossible de tirer un mot cible."));
  }
  return parseBlitzTarget(payload);
}

async function requestBlitzValidation(
  target: string,
  answer: string,
): Promise<BlitzValidation> {
  let response: Response;
  try {
    response = await fetch("/api/blitz/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, answer }),
    });
  } catch {
    throw new Error("Impossible de contacter le serveur.");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(getErrorMessage(payload, "Impossible de valider le mot."));
  }
  return parseBlitzValidation(payload);
}

export function BlitzClient() {
  const [phase, setPhase] = useState<BlitzPhase>("loading");
  const [target, setTarget] = useState<BlitzTarget | null>(null);
  const [input, setInput] = useState("");
  const [session, setSession] = useState<BlitzSessionState>(() =>
    createBlitzSession(0),
  );
  const [remainingMs, setRemainingMs] = useState(BLITZ_INITIAL_TIME_MS);
  const [finishedReason, setFinishedReason] = useState<"time" | "pool">("time");
  const [error, setError] = useState<string | null>(null);

  const phaseRef = useRef<BlitzPhase>("loading");
  const targetRef = useRef<BlitzTarget | null>(null);
  const sessionRef = useRef<BlitzSessionState>(session);
  const acceptedWordsRef = useRef<ReadonlySet<string>>(new Set());
  const usedTargetWordsRef = useRef<Set<string>>(new Set());
  const usedRhymeKeysRef = useRef<Set<string>>(new Set());
  const gameIdRef = useRef(0);
  const targetRequestRef = useRef(0);
  const validationRequestRef = useRef(0);
  const pendingNewGameRef = useRef(true);
  const pendingMinRichnessRef = useRef(1);
  const feedbackTimeoutRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const replayRef = useRef<HTMLButtonElement>(null);

  const commitPhase = useCallback((next: BlitzPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const commitTarget = useCallback((next: BlitzTarget | null) => {
    targetRef.current = next;
    setTarget(next);
  }, []);

  const commitSession = useCallback((next: BlitzSessionState) => {
    sessionRef.current = next;
    acceptedWordsRef.current = next.acceptedWords;
    setSession(next);
  }, []);

  const clearFeedbackTimer = useCallback(() => {
    if (feedbackTimeoutRef.current !== null) {
      window.clearTimeout(feedbackTimeoutRef.current);
      feedbackTimeoutRef.current = null;
    }
  }, []);

  const armFeedbackClear = useCallback(() => {
    clearFeedbackTimer();
    feedbackTimeoutRef.current = window.setTimeout(() => {
      feedbackTimeoutRef.current = null;
      if (phaseRef.current === "finished") return;
      commitSession(clearBlitzFeedback(sessionRef.current));
    }, BLITZ_FEEDBACK_DURATION_MS);
  }, [clearFeedbackTimer, commitSession]);

  const finishGame = useCallback((reason: "time" | "pool" = "time") => {
    if (phaseRef.current === "finished") return;
    clearFeedbackTimer();
    targetRequestRef.current += 1;
    validationRequestRef.current += 1;
    commitTarget(null);
    commitSession({
      ...sessionRef.current,
      feedback: null,
      validating: false,
    });
    setInput("");
    setFinishedReason(reason);
    commitPhase("finished");
  }, [clearFeedbackTimer, commitPhase, commitSession, commitTarget]);

  const loadTarget = useCallback(
    async (gameId: number, minRichness: number, newGame: boolean) => {
      const requestId = ++targetRequestRef.current;
      pendingNewGameRef.current = newGame;
      pendingMinRichnessRef.current = minRichness;
      setError(null);
      if (newGame) {
        commitPhase("loading");
        commitTarget(null);
        setInput("");
        setRemainingMs(BLITZ_INITIAL_TIME_MS);
      } else {
        commitTarget(null);
        setInput("");
      }
      try {
        const nextTarget = await requestBlitzTarget({
          minRichness,
          usedTargetWords: [...usedTargetWordsRef.current],
          usedRhymeKeys: [...usedRhymeKeysRef.current],
        });
        if (
          gameId !== gameIdRef.current ||
          requestId !== targetRequestRef.current
        ) {
          return;
        }
        usedTargetWordsRef.current.add(nextTarget.word);
        if (nextTarget.rhymeKey.length > 0) {
          usedRhymeKeysRef.current.add(nextTarget.rhymeKey);
        }
        if (newGame) {
          const beganAt = performance.now();
          const fresh = createBlitzSession(beganAt);
          commitSession(fresh);
          setRemainingMs(getBlitzRemainingMs(fresh.deadline, beganAt));
          commitTarget(nextTarget);
          commitPhase("playing");
          return;
        }
        if (phaseRef.current !== "playing") return;
        const remaining = getBlitzRemainingMs(
          sessionRef.current.deadline,
          performance.now(),
        );
        commitSession(resetBlitzTarget(sessionRef.current));
        commitTarget(nextTarget);
        setRemainingMs(remaining);
      } catch (caught) {
        if (
          gameId !== gameIdRef.current ||
          requestId !== targetRequestRef.current
        ) {
          return;
        }
        if (phaseRef.current === "finished") return;
        if (caught instanceof BlitzPoolEmptyError) {
          finishGame("pool");
          return;
        }
        setError(
          caught instanceof Error && caught.message.length > 0
            ? caught.message
            : "Impossible de tirer un mot cible.",
        );
        if (!newGame) {
          commitSession({
            ...sessionRef.current,
            validating: false,
          });
        }
      }
    },
    [commitPhase, commitSession, commitTarget, finishGame],
  );

  const startNewGame = useCallback(() => {
    const gameId = ++gameIdRef.current;
    validationRequestRef.current += 1;
    clearFeedbackTimer();
    acceptedWordsRef.current = new Set();
    usedTargetWordsRef.current = new Set();
    usedRhymeKeysRef.current = new Set();
    setFinishedReason("time");
    commitSession(createBlitzSession(0));
    commitPhase("loading");
    commitTarget(null);
    setInput("");
    setError(null);
    setRemainingMs(BLITZ_INITIAL_TIME_MS);
    void loadTarget(gameId, 1, true);
  }, [
    clearFeedbackTimer,
    commitPhase,
    commitSession,
    commitTarget,
    loadTarget,
  ]);

  const retryTarget = useCallback(() => {
    const newGame = pendingNewGameRef.current;
    void loadTarget(
      gameIdRef.current,
      newGame ? 1 : pendingMinRichnessRef.current,
      newGame,
    );
  }, [loadTarget]);

  const submitAnswer = useCallback(async () => {
    if (phaseRef.current !== "playing") return;
    inputRef.current?.focus();
    const currentTarget = targetRef.current;
    if (!currentTarget) return;
    const currentSession = sessionRef.current;
    if (!canSubmitBlitzAnswer(currentSession)) return;
    const rawAnswer = input.trim();
    if (rawAnswer.length === 0) return;

    const answerKey = getBlitzAnswerKey(rawAnswer);
    if (isBlitzDuplicateAnswer(acceptedWordsRef.current, rawAnswer)) {
      commitSession(recordBlitzDuplicate(sessionRef.current));
      armFeedbackClear();
      return;
    }

    const gameId = gameIdRef.current;
    const requestId = ++validationRequestRef.current;
    commitSession(setBlitzValidating(currentSession, true));
    setError(null);

    let result: BlitzValidation;
    try {
      result = await requestBlitzValidation(currentTarget.word, rawAnswer);
    } catch (caught) {
      if (
        gameId !== gameIdRef.current ||
        requestId !== validationRequestRef.current
      ) {
        return;
      }
      if (phaseRef.current === "playing") {
        commitSession(setBlitzValidating(sessionRef.current, false));
        setError(
          caught instanceof Error && caught.message.length > 0
            ? caught.message
            : "Impossible de valider le mot.",
        );
      }
      return;
    }

    if (
      gameId !== gameIdRef.current ||
      requestId !== validationRequestRef.current ||
      phaseRef.current !== "playing"
    ) {
      return;
    }
    const latestTarget = targetRef.current;
    if (
      !latestTarget ||
      latestTarget.word !== currentTarget.word ||
      latestTarget.phon !== currentTarget.phon
    ) {
      return;
    }

    const latestSession = sessionRef.current;
    const now = performance.now();
    if (!canRecordBlitzAnswer(latestSession, now)) {
      finishGame();
      return;
    }
    const required = getBlitzMinRichness(latestSession.found);
    const rejected =
      answerKey === getBlitzAnswerKey(currentTarget.word) ||
      !result.exists ||
      !result.sameRhyme ||
      result.richness < required;

    if (rejected) {
      const updated = recordBlitzWrong(latestSession, now);
      commitSession(updated);
      setRemainingMs(getBlitzRemainingMs(updated.deadline, now));
      armFeedbackClear();
      if (isBlitzTimeUp(updated.deadline, now)) finishGame();
      return;
    }

    const updated = recordBlitzCorrect(
      latestSession,
      now,
      result.richness,
      rawAnswer,
    );
    commitSession(updated);
    setInput("");
    setRemainingMs(getBlitzRemainingMs(updated.deadline, now));
    armFeedbackClear();
    void loadTarget(gameId, getBlitzMinRichness(updated.found), false);
  }, [
    armFeedbackClear,
    commitSession,
    finishGame,
    inputRef,
    input,
    loadTarget,
  ]);

  const handleFormSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      void submitAnswer();
    },
    [submitAnswer],
  );

  const handleInputKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.nativeEvent.isComposing) return;
      const isEnter = event.key === "Enter";
      const isSpace = event.key === " " || event.code === "Space";
      if (!isEnter && !isSpace) return;
      event.preventDefault();
      if (event.repeat) return;
      void submitAnswer();
    },
    [submitAnswer],
  );

  useEffect(() => {
    startNewGame();
    return () => {
      gameIdRef.current += 1;
      targetRequestRef.current += 1;
      validationRequestRef.current += 1;
      clearFeedbackTimer();
    };
  }, [clearFeedbackTimer, startNewGame]);

  useEffect(() => {
    if (phase !== "playing") return;
    if (session.deadline <= 0) return;
    const deadline = session.deadline;
    let frameId = 0;
    let lastShownSeconds = -1;
    const tick = () => {
      const now = performance.now();
      const remaining = getBlitzRemainingMs(deadline, now);
      if (remaining <= 0) {
        setRemainingMs(0);
        finishGame();
        return;
      }
      const seconds = getBlitzRemainingSeconds(remaining);
      if (seconds !== lastShownSeconds) {
        lastShownSeconds = seconds;
        setRemainingMs(remaining);
      }
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [phase, session.deadline, finishGame]);

  useEffect(() => {
    if (phase === "playing" && target !== null) {
      inputRef.current?.focus();
    }
  }, [phase, target]);

  useEffect(() => {
    if (phase === "finished") {
      replayRef.current?.focus();
    }
  }, [phase]);

  const seconds = getBlitzRemainingSeconds(remainingMs);
  const feedback = session.feedback;
  const validating = session.validating;

  return (
    <section
      aria-label="Blitz"
      className="flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-950 sm:p-7"
    >
      {phase === "finished" ? (
        <div className="flex flex-col items-center gap-6 py-4 text-center">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              {finishedReason === "pool" ? "Pool épuisé." : "Temps écoulé."}
            </h2>
            {finishedReason === "pool" ? (
              <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
                Tous les mots cibles disponibles ont été tirés.
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
              Score total
            </p>
            <p className="mt-1 font-mono text-5xl font-semibold tabular-nums text-stone-900 dark:text-stone-100">
              {session.score}
            </p>
          </div>
          <dl className="grid w-full max-w-md grid-cols-2 gap-3">
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <dt className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Mots trouvés
              </dt>
              <dd className="mt-1 font-mono text-2xl tabular-nums text-stone-900 dark:text-stone-100">
                {session.found}
              </dd>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <dt className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Mots ratés
              </dt>
              <dd className="mt-1 font-mono text-2xl tabular-nums text-stone-900 dark:text-stone-100">
                {session.missed}
              </dd>
            </div>
          </dl>
          <button
            ref={replayRef}
            type="button"
            onClick={startNewGame}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-stone-900 px-6 text-sm font-medium text-white transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900"
          >
            Rejouer
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <p className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Temps
              </p>
              <p
                aria-label={`Compte à rebours : ${seconds} secondes`}
                className="mt-1 font-mono text-3xl font-semibold tabular-nums text-stone-900 dark:text-stone-100"
              >
                {phase === "loading" ? "—" : `${seconds} s`}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <p className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Score total
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                {session.score}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <p className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Mots trouvés
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                {session.found}
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 dark:border-stone-800 dark:bg-stone-900/60">
              <p className="text-xs uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                Mots ratés
              </p>
              <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                {session.missed}
              </p>
            </div>
          </div>

          <div
            aria-live="polite"
            aria-atomic="true"
            className={`rounded-2xl border px-4 py-10 text-center transition-colors duration-150 sm:px-8 sm:py-12 ${getBlitzFeedbackClassName(feedback)}`}
          >
            {target ? (
              <p className="break-words text-4xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 sm:text-6xl">
                {target.word}
              </p>
            ) : (
              <p className="text-sm text-stone-600 dark:text-stone-300">
                Recherche d’un mot cible…
              </p>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="flex flex-col gap-3 sm:flex-row">
            <label htmlFor="blitz-answer" className="sr-only">
              Votre rime
            </label>
            <input
              id="blitz-answer"
              ref={inputRef}
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleInputKeyDown}
              maxLength={64}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              placeholder="Saisissez une rime…"
              className="h-12 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-4 text-base text-stone-900 outline-none transition placeholder:text-stone-400 focus-visible:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:placeholder:text-stone-500 dark:focus-visible:border-stone-400 dark:focus-visible:ring-stone-500"
            />
            <button
              type="submit"
              disabled={phase !== "playing" || target === null || validating}
              onMouseDown={(event) => event.preventDefault()}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-stone-900 px-6 text-sm font-medium text-white transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900"
            >
              Valider
            </button>
          </form>

          <p className="sr-only" role="status">
            {feedback === "correct"
              ? "Mot accepté."
              : feedback === "wrong"
                ? "Mot refusé."
                : ""}
          </p>

          {error ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={retryTarget}
                className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-40 dark:border-rose-500/40 dark:bg-stone-950 dark:text-rose-100 dark:hover:bg-rose-500/20"
              >
                Réessayer
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
