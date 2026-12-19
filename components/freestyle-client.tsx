"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  FreestyleDraw,
  FreestyleDrawRequest,
  FreestyleWord,
} from "../lib/freestyle";
import {
  FREESTYLE_INTERVAL_MS,
  advanceFreestyleWord,
  appendFreestyleHistory,
  createFreestyleHistoryEntry,
  formatFreestyleClock,
  getFreestyleChangeProgress,
  getNextFreestyleRequest,
  shouldAdvanceFreestyle,
  skipFreestyleWord,
  type FreestyleHistoryEntry,
} from "../lib/freestyle-session";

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

function parseFreestyleWord(value: unknown): FreestyleWord {
  if (!isRecord(value)) {
    throw new Error("Réponse inattendue du serveur.");
  }
  const { word, phon, rhymeKey } = value;
  if (
    typeof word !== "string" ||
    typeof phon !== "string" ||
    typeof rhymeKey !== "string" ||
    word.length === 0 ||
    phon.length === 0 ||
    rhymeKey.length === 0
  ) {
    throw new Error("Réponse inattendue du serveur.");
  }
  return { word, phon, rhymeKey };
}

function parseFreestyleDraw(payload: unknown): FreestyleDraw {
  if (!isRecord(payload)) {
    throw new Error("Réponse inattendue du serveur.");
  }
  const { context, rhymesWith, rhymes, fallback } = payload;
  if (
    (context !== "first" && context !== "second") ||
    (rhymesWith !== null && typeof rhymesWith !== "string") ||
    (rhymes !== null && typeof rhymes !== "boolean") ||
    typeof fallback !== "boolean"
  ) {
    throw new Error("Réponse inattendue du serveur.");
  }
  return {
    context,
    word: parseFreestyleWord(payload.word),
    rhymesWith,
    rhymes,
    fallback,
  };
}

async function requestFreestyleWord(
  request: FreestyleDrawRequest,
  usedWords: readonly string[],
): Promise<FreestyleDraw> {
  let response: Response;
  try {
    response = await fetch("/api/freestyle/next", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, usedWords }),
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
    throw new Error(getErrorMessage(payload, "Impossible de tirer un mot."));
  }
  return parseFreestyleDraw(payload);
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest("input, textarea, select, button, a") !== null)
  );
}

interface FreestyleDisplay {
  id: number;
  draw: FreestyleDraw;
}

export function FreestyleClient() {
  const [current, setCurrent] = useState<FreestyleDisplay | null>(null);
  const [next, setNext] = useState<FreestyleDisplay | null>(null);
  const [history, setHistory] = useState<FreestyleHistoryEntry[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [wordStartedAt, setWordStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(true);
  const [nextLoading, setNextLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedWords, setUsedWords] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const operationRef = useRef(0);
  const historyIdRef = useRef(0);
  const usedWordsRef = useRef<Set<string>>(new Set());

  const rememberDrawnWord = useCallback((word: string) => {
    if (usedWordsRef.current.has(word)) return;
    const next = new Set(usedWordsRef.current);
    next.add(word);
    usedWordsRef.current = next;
    setUsedWords(next);
  }, []);

  const fetchNextFor = useCallback(
    async (
      currentDraw: FreestyleDraw,
      operation: number,
      request: FreestyleDrawRequest = getNextFreestyleRequest(currentDraw),
    ) => {
      setNextLoading(true);
      setNext(null);
      setError(null);
      try {
        const nextDraw = await requestFreestyleWord(request, [
          ...usedWordsRef.current,
        ]);
        if (operation !== operationRef.current) return;
        rememberDrawnWord(nextDraw.word.word);
        const display = { id: ++historyIdRef.current, draw: nextDraw };
        setNext(display);
        setHistory((previous) =>
          appendFreestyleHistory(
            previous,
            createFreestyleHistoryEntry(display.id, nextDraw.word, true),
          ),
        );
      } catch (caught) {
        if (operation !== operationRef.current) return;
        setError(
          caught instanceof Error && caught.message.length > 0
            ? caught.message
            : "Impossible de préparer le mot suivant.",
        );
      } finally {
        if (operation === operationRef.current) setNextLoading(false);
      }
    },
    [rememberDrawnWord],
  );

  const loadNewPair = useCallback(
    async (request: FreestyleDrawRequest = { context: "first" }) => {
      const operation = ++operationRef.current;
      setLoading(true);
      setNextLoading(false);
      setError(null);
      setCurrent(null);
      setNext(null);
      setWordStartedAt(null);
      try {
        const first = await requestFreestyleWord(request, [
          ...usedWordsRef.current,
        ]);
        if (operation !== operationRef.current) return;
        rememberDrawnWord(first.word.word);
        const display = { id: ++historyIdRef.current, draw: first };
        const timestamp = Date.now();
        setCurrent(display);
        setHistory((previous) =>
          appendFreestyleHistory(
            previous,
            createFreestyleHistoryEntry(display.id, first.word, false),
          ),
        );
        setWordStartedAt(timestamp);
        setStartedAt((previous) => previous ?? timestamp);
        setNow(timestamp);
        setLoading(false);
        void fetchNextFor(first, operation);
      } catch (caught) {
        if (operation !== operationRef.current) return;
        setError(
          caught instanceof Error && caught.message.length > 0
            ? caught.message
            : "Impossible de charger un mot.",
        );
        setLoading(false);
      }
    },
    [fetchNextFor, rememberDrawnWord],
  );

  const advance = useCallback(() => {
    if (!current || !next) return;
    const operation = ++operationRef.current;
    const transition = advanceFreestyleWord(history, next.draw, next.id);
    setHistory(transition.history);
    setCurrent({ id: next.id, draw: transition.current });
    setError(null);
    const timestamp = Date.now();
    setWordStartedAt(timestamp);
    setNow(timestamp);
    void fetchNextFor(transition.current, operation, transition.request);
  }, [current, next, history, fetchNextFor]);

  const handleSkip = useCallback(() => {
    if (!current) return;
    const transition = skipFreestyleWord(history, current.id, next?.id ?? null);
    setHistory(transition.history);
    void loadNewPair(transition.request);
  }, [current, next, history, loadNewPair]);

  const handleRetry = useCallback(() => {
    if (current) {
      void fetchNextFor(current.draw, operationRef.current);
      return;
    }
    void loadNewPair();
  }, [current, fetchNextFor, loadNewPair]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const intervalId = window.setInterval(tick, 100);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    void loadNewPair();
    return () => {
      operationRef.current += 1;
    };
  }, [loadNewPair]);

  useEffect(() => {
    if (!current || wordStartedAt === null) return;
    if (shouldAdvanceFreestyle(now - wordStartedAt, next !== null)) {
      advance();
    }
  }, [current, wordStartedAt, now, next, advance]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== " ") return;
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isInteractiveTarget(event.target)) return;
      event.preventDefault();
      handleSkip();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSkip]);

  const currentDraw = current?.draw ?? null;
  const nextDraw = next?.draw ?? null;
  const sinceWordMs =
    wordStartedAt !== null && now > 0 ? Math.max(0, now - wordStartedAt) : 0;
  const globalElapsedMs =
    startedAt !== null && now > 0 ? Math.max(0, now - startedAt) : 0;
  const progress = getFreestyleChangeProgress(sinceWordMs);
  const remainingSeconds = Math.max(
    0,
    Math.ceil((FREESTYLE_INTERVAL_MS - sinceWordMs) / 1000),
  );

  return (
    <section
      aria-label="Freestyle"
      className="flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-950 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
            Chronomètre
          </span>
          <span className="font-mono text-lg tabular-nums text-stone-900 dark:text-stone-100">
            {formatFreestyleClock(globalElapsedMs)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSkip}
            disabled={!current}
            aria-keyshortcuts="Space"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-stone-900 px-4 text-sm font-medium text-white transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900"
          >
            Suivant
          </button>
          <kbd className="rounded-md border border-stone-200 bg-stone-50 px-2 py-1 font-sans text-[11px] text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
            Espace
          </kbd>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-8 text-center dark:border-stone-800 dark:bg-stone-900/60 sm:px-8 sm:py-10">
        {currentDraw ? (
          <div aria-live="polite" aria-atomic="true">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
              {currentDraw.context === "first" ? "Mot 1" : "Mot 2"}
              {currentDraw.context === "second"
                ? currentDraw.fallback
                  ? " · non rimant"
                  : ` · rime avec « ${currentDraw.rhymesWith} »`
                : " · début de paire"}
            </p>
            <p className="mt-3 break-words text-4xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 sm:text-6xl">
              {currentDraw.word.word}
            </p>
            <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-sm text-stone-600 dark:text-stone-300">
              <span>/{currentDraw.word.phon}/</span>
              <span>clé {currentDraw.word.rhymeKey}</span>
            </p>
          </div>
        ) : loading ? (
          <div role="status">
            <p className="text-sm text-stone-500 dark:text-stone-400">
              Chargement d’un mot…
            </p>
          </div>
        ) : (
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Le mot n’a pas pu être chargé.
          </p>
        )}
      </div>

      {currentDraw ? (
        <div className="rounded-xl border border-stone-200 px-4 py-3 dark:border-stone-800">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
            Mot suivant
            {nextDraw
              ? nextDraw.context === "second"
                ? " (Mot 2)"
                : " (Mot 1 · nouvelle paire)"
              : ""}
          </p>
          {nextDraw ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-700 dark:text-stone-200">
              <span className="font-medium text-stone-900 dark:text-stone-100">
                {nextDraw.word.word}
              </span>
              <span className="font-mono text-xs text-stone-600 dark:text-stone-300">
                /{nextDraw.word.phon}/
              </span>
              <span className="font-mono text-xs text-stone-600 dark:text-stone-300">
                clé {nextDraw.word.rhymeKey}
              </span>
              {nextDraw.fallback ? (
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  non rimant
                </span>
              ) : nextDraw.rhymes && nextDraw.rhymesWith ? (
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  rime avec « {nextDraw.rhymesWith} »
                </span>
              ) : null}
            </p>
          ) : nextLoading ? (
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              Recherche du mot suivant…
            </p>
          ) : (
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              —
            </p>
          )}
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
          <span>Changement dans</span>
          <span className="font-mono tabular-nums">
            {currentDraw ? `${remainingSeconds} s` : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Temps écoulé avant le prochain mot"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuetext={`${remainingSeconds} secondes restantes`}
          className="h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800"
        >
          <div
            className="h-full rounded-full bg-stone-900 dark:bg-stone-100"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-100"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 transition hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-40 dark:border-rose-500/40 dark:bg-stone-950 dark:text-rose-100 dark:hover:bg-rose-500/20"
          >
            Réessayer
          </button>
        </div>
      ) : null}

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-xs font-medium uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">
            10 derniers mots
          </h2>
          <span className="text-xs text-stone-500 dark:text-stone-400">
            {usedWords.size} mots uniques tirés
          </span>
        </div>
        {history.length > 0 ? (
          <ol
            aria-label="Historique des dix derniers mots"
            className="mt-2 flex flex-wrap gap-2 text-xs"
          >
            {history.map((entry) => (
              <li
                key={entry.id}
                title={
                  entry.pending
                    ? "Mot préchargé, pas encore utilisé"
                    : entry.skipped
                      ? "Mot passé"
                      : undefined
                }
                className={
                  entry.pending
                    ? "rounded-md border border-dashed border-stone-300 px-2 py-1 italic text-stone-400 dark:border-stone-700 dark:text-stone-500"
                    : entry.skipped
                      ? "rounded-md border border-stone-200/70 px-2 py-1 font-medium italic text-stone-400 line-through decoration-stone-300 dark:border-stone-800 dark:text-stone-500"
                      : "rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-stone-600 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
                }
              >
                {entry.word.word}
                {entry.pending ? (
                  <span className="sr-only"> (préchargé, pas encore utilisé)</span>
                ) : null}
                {entry.skipped ? <span className="sr-only"> (passé)</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            Aucun mot pour l’instant.
          </p>
        )}
      </div>
    </section>
  );
}
