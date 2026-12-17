"use client";

import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type {
  AnalyzedWord,
  RhymeSuggestion,
  SuggestionResult,
  TextAnalysis,
} from "../lib/analyzer";
import { formatSyllables } from "../lib/presentation";

const GROUP_COLOR_CLASSES = [
  "bg-rose-200 text-rose-950 dark:bg-rose-500/40 dark:text-rose-50",
  "bg-orange-200 text-orange-950 dark:bg-orange-500/40 dark:text-orange-50",
  "bg-amber-200 text-amber-950 dark:bg-amber-500/40 dark:text-amber-50",
  "bg-lime-200 text-lime-950 dark:bg-lime-500/40 dark:text-lime-50",
  "bg-emerald-200 text-emerald-950 dark:bg-emerald-500/40 dark:text-emerald-50",
  "bg-teal-200 text-teal-950 dark:bg-teal-500/40 dark:text-teal-50",
  "bg-sky-200 text-sky-950 dark:bg-sky-500/40 dark:text-sky-50",
  "bg-indigo-200 text-indigo-950 dark:bg-indigo-500/40 dark:text-indigo-50",
  "bg-violet-200 text-violet-950 dark:bg-violet-500/40 dark:text-violet-50",
  "bg-fuchsia-200 text-fuchsia-950 dark:bg-fuchsia-500/40 dark:text-fuchsia-50",
];

function getErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null) {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === "string" && error.length > 0) return error;
  }
  return fallback;
}

function formatSyllablesWithUnknown(
  syllables: number,
  unknownCount: number,
): string {
  return `${formatSyllables(syllables)}${unknownCount > 0 ? " + ?" : ""}`;
}

function renderWordContent(word: AnalyzedWord): ReactNode {
  if (
    word.highlightStart === null ||
    word.highlightEnd === null ||
    word.colorIndex === null
  ) {
    return word.raw;
  }

  const start = Math.max(0, Math.min(word.raw.length, word.highlightStart - word.start));
  if (start >= word.raw.length) return word.raw;

  const colorClass =
    GROUP_COLOR_CLASSES[word.colorIndex % GROUP_COLOR_CLASSES.length];
  return (
    <>
      {word.raw.slice(0, start)}
      <mark className={`rounded-sm px-0.5 ${colorClass}`}>
        {word.raw.slice(start)}
      </mark>
    </>
  );
}

interface WordMenuProps {
  word: AnalyzedWord;
  menuRef: RefObject<HTMLDivElement | null>;
  leftOffset: number;
  onReplace: (replacement: string) => void;
  onClose: () => void;
}

function WordMenu({
  word,
  menuRef,
  leftOffset,
  onReplace,
  onClose,
}: WordMenuProps) {
  const [suggestions, setSuggestions] = useState<RhymeSuggestion[]>([]);
  const [suggestStatus, setSuggestStatus] = useState<
    "loading" | "ready" | "error"
  >(word.known ? "loading" : "ready");
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [completions, setCompletions] = useState<RhymeSuggestion[]>([]);
  const [completionsStatus, setCompletionsStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [completionsError, setCompletionsError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const manualErrorId = useId();
  const trimmedManual = manualQuery.trim();

  useEffect(() => {
    if (!word.known) return;

    const controller = new AbortController();
    setSuggestStatus("loading");
    setSuggestError(null);
    fetch("/api/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: word.normalized }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            getErrorMessage(payload, "Impossible de charger les suggestions."),
          );
        }
        return payload as SuggestionResult;
      })
      .then((data) => {
        setSuggestions(data.suggestions ?? []);
        setSuggestStatus("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setSuggestStatus("error");
        setSuggestError(
          error instanceof Error
            ? error.message
            : "Impossible de charger les suggestions.",
        );
      });

    return () => controller.abort();
  }, [word.known, word.normalized]);

  useEffect(() => {
    if (!word.known || trimmedManual.length === 0) {
      setCompletions([]);
      setCompletionsStatus("idle");
      setCompletionsError(null);
      return;
    }

    const controller = new AbortController();
    setCompletionsStatus("loading");
    setCompletionsError(null);
    const timer = window.setTimeout(() => {
      fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: word.normalized,
          prefix: trimmedManual,
        }),
        signal: controller.signal,
      })
        .then(async (response) => {
          const payload: unknown = await response.json().catch(() => null);
          if (!response.ok) {
            throw new Error(
              getErrorMessage(payload, "Impossible de compléter la saisie."),
            );
          }
          return payload as SuggestionResult;
        })
        .then((data) => {
          setCompletions(data.completions ?? []);
          setCompletionsStatus("ready");
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setCompletions([]);
          setCompletionsStatus("error");
          setCompletionsError(
            error instanceof Error
              ? error.message
              : "Impossible de compléter la saisie.",
          );
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [word.known, word.normalized, trimmedManual]);

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedManual) {
      setManualError("Saisissez un mot à remplacer.");
      inputRef.current?.focus();
      return;
    }
    setManualError(null);
    onReplace(trimmedManual);
  }

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label={`Remplacer ${word.raw}`}
      style={{ left: leftOffset }}
      className="absolute z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-stone-200 bg-white p-3 text-left font-normal text-stone-900 shadow-xl dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-base font-semibold tracking-tight">
            {word.raw}
          </p>
          {word.known ? (
            <div className="mt-1 space-y-0.5 text-xs text-stone-600 dark:text-stone-300">
              <p>
                Phonétique :{" "}
                <code className="font-mono text-stone-800 dark:text-stone-100">
                  {word.phon}
                </code>
              </p>
              <p>
                Clé de rime :{" "}
                <code className="font-mono text-stone-800 dark:text-stone-100">
                  {word.rhymeKey ?? "—"}
                </code>
              </p>
            </div>
          ) : (
            <p className="mt-1 text-xs leading-5 text-stone-600 dark:text-stone-300">
              Mot absent du dictionnaire : aucune suggestion de rime n’est
              possible.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100 dark:focus-visible:ring-stone-500"
        >
          Fermer
        </button>
      </div>

      {word.known ? (
        <>
          <div className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-700">
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
              Suggestions de rimes
            </p>
            {suggestStatus === "loading" ? (
              <p
                role="status"
                className="mt-2 text-sm text-stone-600 dark:text-stone-300"
              >
                Chargement des suggestions…
              </p>
            ) : null}
            {suggestStatus === "error" ? (
              <p
                role="alert"
                className="mt-2 text-sm text-red-700 dark:text-red-400"
              >
                {suggestError}
              </p>
            ) : null}
            {suggestStatus === "ready" && suggestions.length === 0 ? (
              <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
                Aucune suggestion de rime.
              </p>
            ) : null}
            {suggestions.length > 0 ? (
              <ul className="mt-1.5 max-h-56 space-y-0.5 overflow-y-auto">
                {suggestions.map((suggestion) => (
                  <li key={`${suggestion.word}-${suggestion.phon}`}>
                    <button
                      type="button"
                      onClick={() => onReplace(suggestion.word)}
                      className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:hover:bg-stone-800 dark:focus-visible:ring-stone-500"
                    >
                      <span className="min-w-0 break-words text-sm font-medium text-stone-900 dark:text-stone-100">
                        {suggestion.word}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-stone-500 dark:text-stone-400">
                        {suggestion.phon} · {formatSyllables(suggestion.syllables)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <form
            onSubmit={handleManualSubmit}
            noValidate
            className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-700"
          >
            <label
              htmlFor={inputId}
              className="block text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400"
            >
              Saisie manuelle
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                value={manualQuery}
                onChange={(event) => {
                  setManualQuery(event.target.value);
                  if (manualError) setManualError(null);
                }}
                placeholder="Écrire un mot…"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                aria-invalid={manualError ? true : undefined}
                aria-describedby={manualError ? manualErrorId : undefined}
                className="h-9 min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-200 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:focus:border-stone-500 dark:focus-visible:ring-stone-600"
              />
              <button
                type="submit"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-stone-900 px-3 text-sm font-semibold text-white transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-100 dark:focus-visible:ring-offset-stone-900"
              >
                Remplacer
              </button>
            </div>
            {manualError ? (
              <p
                id={manualErrorId}
                role="alert"
                className="mt-1.5 text-xs text-red-700 dark:text-red-400"
              >
                {manualError}
              </p>
            ) : null}
            {trimmedManual.length > 0 ? (
              <div className="mt-2">
                {completionsStatus === "loading" ? (
                  <p
                    role="status"
                    className="text-xs text-stone-500 dark:text-stone-400"
                  >
                    Recherche…
                  </p>
                ) : null}
                {completionsStatus === "error" ? (
                  <p
                    role="alert"
                    className="text-xs text-red-700 dark:text-red-400"
                  >
                    {completionsError}
                  </p>
                ) : null}
                {completionsStatus === "ready" && completions.length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Aucune complétion.
                  </p>
                ) : null}
                {completions.length > 0 ? (
                  <ul
                    aria-label="Complétions"
                    className="max-h-40 space-y-0.5 overflow-y-auto"
                  >
                    {completions.map((completion) => (
                      <li key={`${completion.word}-${completion.phon}`}>
                        <button
                          type="button"
                          onClick={() => onReplace(completion.word)}
                          className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:hover:bg-stone-800 dark:focus-visible:ring-stone-500"
                        >
                          <span className="min-w-0 break-words text-sm font-medium text-stone-900 dark:text-stone-100">
                            {completion.word}
                          </span>
                          <span className="shrink-0 font-mono text-xs text-stone-500 dark:text-stone-400">
                            {completion.phon} · {formatSyllables(completion.syllables)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </form>
        </>
      ) : null}
    </div>
  );
}

export function TextAnalyzer() {
  const [text, setText] = useState("");
  const [analysis, setAnalysis] = useState<TextAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeWordId, setActiveWordId] = useState<string | null>(null);
  const [menuLeftOffset, setMenuLeftOffset] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);
  const scrollOnResultRef = useRef(false);
  const requestSequence = useRef(0);
  const textareaId = useId();
  const textErrorId = useId();
  const activeWord =
    analysis?.words.find((word) => word.id === activeWordId) ?? null;

  useEffect(() => {
    if (!activeWordId) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      setActiveWordId(null);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setActiveWordId(null);
      anchorRef.current?.focus();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeWordId]);

  useEffect(() => {
    if (!analysis || !scrollOnResultRef.current) return;
    scrollOnResultRef.current = false;
    if (analysis.words.length === 0) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [analysis]);

  async function runAnalysis(
    value: string,
    options: { scrollToResult?: boolean } = {},
  ) {
    const sequence = requestSequence.current + 1;
    requestSequence.current = sequence;
    scrollOnResultRef.current = options.scrollToResult === true;
    setIsAnalyzing(true);
    setError(null);
    setAnalysis(null);
    setActiveWordId(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, "L’analyse a échoué. Réessayez."),
        );
      }
      if (sequence !== requestSequence.current) return;
      setAnalysis(payload as TextAnalysis);
    } catch (caught: unknown) {
      if (sequence !== requestSequence.current) return;
      scrollOnResultRef.current = false;
      setError(
        caught instanceof Error
          ? caught.message
          : "L’analyse a échoué. Réessayez.",
      );
    } finally {
      if (sequence === requestSequence.current) setIsAnalyzing(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) {
      requestSequence.current += 1;
      scrollOnResultRef.current = false;
      setIsAnalyzing(false);
      setAnalysis(null);
      setError("Saisissez un texte à analyser.");
      textareaRef.current?.focus();
      return;
    }
    void runAnalysis(text, { scrollToResult: true });
  }

  function handleTextChange(value: string) {
    setText(value);
    setAnalysis(null);
    setError(null);
    setActiveWordId(null);
    scrollOnResultRef.current = false;
    requestSequence.current += 1;
    setIsAnalyzing(false);
  }

  function handleWordClick(
    word: AnalyzedWord,
    event: MouseEvent<HTMLButtonElement>,
  ) {
    if (activeWordId === word.id) {
      setActiveWordId(null);
      return;
    }
    const button = event.currentTarget;
    anchorRef.current = button;
    const rect = button.getBoundingClientRect();
    const viewportPadding = 8;
    const menuWidth = Math.min(320, window.innerWidth - viewportPadding * 2);
    const clampedLeft = Math.max(
      viewportPadding,
      Math.min(rect.left, window.innerWidth - viewportPadding - menuWidth),
    );
    setMenuLeftOffset(clampedLeft - rect.left);
    setActiveWordId(word.id);
  }

  function handleReplace(replacement: string) {
    if (!analysis || !activeWord) return;
    const trimmed = replacement.trim();
    if (!trimmed) return;
    const nextText = `${text.slice(0, activeWord.start)}${trimmed}${text.slice(activeWord.end)}`;
    setText(nextText);
    setActiveWordId(null);
    void runAnalysis(nextText);
  }

  const renderedText: ReactNode[] = [];
  if (analysis) {
    let cursor = 0;
    for (const word of analysis.words) {
      if (word.start > cursor) {
        renderedText.push(
          <Fragment key={`gap-${cursor}`}>
            {analysis.text.slice(cursor, word.start)}
          </Fragment>,
        );
      }
      const isActive = activeWordId === word.id;
      renderedText.push(
        <span
          key={word.id}
          className="relative inline-block max-w-full align-baseline"
        >
          <button
            ref={isActive ? anchorRef : undefined}
            type="button"
            onClick={(event) => handleWordClick(word, event)}
            aria-haspopup="dialog"
            aria-expanded={isActive}
            className={`rounded-md px-0.5 text-left font-medium text-stone-800 transition hover:bg-stone-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:text-stone-100 dark:hover:bg-stone-700/70 dark:focus-visible:ring-stone-500 ${
              isActive ? "bg-stone-200/80 dark:bg-stone-700/80" : ""
            }`}
          >
            {renderWordContent(word)}
            {!word.known ? (
              <>
                <span
                  aria-hidden="true"
                  className="ml-0.5 align-super text-xs font-semibold text-red-700 dark:text-red-400"
                >
                  ?
                </span>
                <span className="sr-only"> (absent du dictionnaire)</span>
              </>
            ) : null}
          </button>
          {isActive ? (
            <WordMenu
              key={word.id}
              word={word}
              menuRef={menuRef}
              leftOffset={menuLeftOffset}
              onReplace={handleReplace}
              onClose={() => setActiveWordId(null)}
            />
          ) : null}
        </span>,
      );
      cursor = word.end;
    }
    if (cursor < analysis.text.length) {
      renderedText.push(
        <Fragment key={`gap-${cursor}`}>
          {analysis.text.slice(cursor)}
        </Fragment>,
      );
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900 sm:p-6">
        <form
          onSubmit={handleSubmit}
          noValidate
          aria-busy={isAnalyzing}
          className="flex flex-col gap-3"
        >
          <div>
            <label
              htmlFor={textareaId}
              className="mb-1.5 block text-sm font-medium text-stone-800 dark:text-stone-200"
            >
              Texte à analyser
            </label>
            <textarea
              ref={textareaRef}
              id={textareaId}
              value={text}
              onChange={(event) => handleTextChange(event.target.value)}
              rows={6}
              placeholder="Collez ou saisissez votre texte…"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? textErrorId : undefined}
              className="min-h-36 w-full resize-y rounded-xl border border-stone-300 bg-white px-4 py-3 text-base leading-7 text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-200 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:focus:border-stone-500 dark:focus-visible:ring-stone-600"
            />
            {error ? (
              <p
                id={textErrorId}
                role="alert"
                className="mt-2 text-sm text-red-700 dark:text-red-400"
              >
                {error}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-5 text-stone-500 dark:text-stone-400">
              Les mots absents du dictionnaire sont signalés par « ? ».
            </p>
            <button
              type="submit"
              disabled={isAnalyzing}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-100 dark:focus-visible:ring-offset-stone-900"
            >
              {isAnalyzing ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white dark:border-stone-900/30 dark:border-t-stone-900"
                />
              ) : null}
              {isAnalyzing ? "Analyse…" : "Analyser"}
            </button>
          </div>
        </form>
      </section>

      {analysis ? (
        <section
          ref={resultRef}
          aria-label="Résultat de l’analyse"
          className="scroll-mt-6 rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-stone-200 bg-stone-100 px-4 py-3 dark:border-stone-700 dark:bg-stone-800 sm:px-6">
            <h2 className="text-sm font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              Résultat
            </h2>
            {analysis.groups.length > 0 ? (
              <p className="text-xs text-stone-600 dark:text-stone-300">
                Les mêmes couleurs signalent des mots qui riment entre eux.
              </p>
            ) : null}
          </div>

          <div className="whitespace-pre-wrap break-words px-4 py-5 text-lg leading-9 text-stone-800 dark:text-stone-100 sm:px-6">
            {renderedText}
          </div>

          <div className="rounded-b-2xl border-t border-stone-200 px-4 py-4 dark:border-stone-800 sm:px-6">
            <h3 className="text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
              Syllabes
            </h3>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-stone-700 dark:text-stone-200">
              {analysis.lines.map((line) => (
                <span
                  key={line.index}
                  className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 dark:border-stone-700 dark:bg-stone-800"
                >
                  Ligne {line.index + 1} :{" "}
                  {formatSyllablesWithUnknown(line.syllables, line.unknownCount)}
                </span>
              ))}
              <span className="rounded-lg border border-stone-300 bg-stone-200 px-2.5 py-1 font-semibold text-stone-900 dark:border-stone-600 dark:bg-stone-700 dark:text-stone-100">
                Total :{" "}
                {formatSyllablesWithUnknown(
                  analysis.totalSyllables,
                  analysis.unknownCount,
                )}
              </span>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
