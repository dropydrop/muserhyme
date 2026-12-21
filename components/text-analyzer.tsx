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
  SoundDeviceType,
  SuggestionResult,
  TextAnalysis,
} from "../lib/analyzer";
import { normalizeWord } from "../lib/normalize";
import { formatSyllables } from "../lib/presentation";

const ASSONANCE_UNDERLINE_CLASS = "device-assonance";
const ALLITERATION_UNDERLINE_CLASS = "device-alliteration";
const ASSONANCE_DEVICE_TITLE =
  "Assonance : voyelle commune hors schwa, dans le même ordre.";
const ALLITERATION_DEVICE_TITLE =
  "Allitération : consonne commune au même rang, en privilégiant l’attaque.";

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

interface WordDeviceHighlight {
  type: SoundDeviceType;
  start: number;
  end: number;
  phoneme: string;
}

interface DeviceRange {
  start: number;
  end: number;
}

interface WordSoundDeviceInfo {
  type: SoundDeviceType;
  partnerWords: string[];
  matchedPhonemes: string[];
}

function mergeDeviceRanges(
  highlights: readonly WordDeviceHighlight[],
  type: SoundDeviceType,
  wordLength: number,
): DeviceRange[] {
  const ranges = highlights
    .filter((highlight) => highlight.type === type)
    .map((highlight) => ({
      start: Math.max(0, Math.min(wordLength, highlight.start)),
      end: Math.max(0, Math.min(wordLength, highlight.end)),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: DeviceRange[] = [];
  for (const range of ranges) {
    const previous = merged[merged.length - 1];
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

function renderDeviceSlice(
  raw: string,
  sliceStart: number,
  sliceEnd: number,
  assonanceRanges: readonly DeviceRange[],
  alliterationRanges: readonly DeviceRange[],
): ReactNode {
  if (sliceEnd <= sliceStart) return null;

  const boundaries = new Set<number>([sliceStart, sliceEnd]);
  for (const range of [...assonanceRanges, ...alliterationRanges]) {
    const start = Math.max(sliceStart, range.start);
    const end = Math.min(sliceEnd, range.end);
    if (end > start) {
      boundaries.add(start);
      boundaries.add(end);
    }
  }
  const points = Array.from(boundaries).sort((a, b) => a - b);

  return points.slice(0, -1).map((point, index) => {
    const next = points[index + 1];
    const hasAssonance = assonanceRanges.some(
      (range) => range.start <= point && range.end >= next,
    );
    const hasAlliteration = alliterationRanges.some(
      (range) => range.start <= point && range.end >= next,
    );
    let content: ReactNode = raw.slice(point, next);
    if (hasAlliteration) {
      content = (
        <span
          className={ALLITERATION_UNDERLINE_CLASS}
          title={ALLITERATION_DEVICE_TITLE}
        >
          {content}
        </span>
      );
    }
    if (hasAssonance) {
      content = (
        <span
          className={ASSONANCE_UNDERLINE_CLASS}
          title={ASSONANCE_DEVICE_TITLE}
        >
          {content}
        </span>
      );
    }
    return <Fragment key={`${point}-${next}`}>{content}</Fragment>;
  });
}

function renderWordWithDevices(
  word: AnalyzedWord,
  highlights: readonly WordDeviceHighlight[] | undefined,
): ReactNode {
  const raw = word.raw;
  const wordLength = raw.length;
  const assonanceRanges = mergeDeviceRanges(
    highlights ?? [],
    "assonance",
    wordLength,
  );
  const alliterationRanges = mergeDeviceRanges(
    highlights ?? [],
    "alliteration",
    wordLength,
  );

  const highlightStart = word.highlightStart;
  const highlightEnd = word.highlightEnd;
  const colorIndex = word.colorIndex;
  if (
    highlightStart === null ||
    highlightEnd === null ||
    colorIndex === null
  ) {
    return renderDeviceSlice(
      raw,
      0,
      wordLength,
      assonanceRanges,
      alliterationRanges,
    );
  }

  const rhymeStart = Math.max(
    0,
    Math.min(wordLength, highlightStart - word.start),
  );
  const colorClass =
    GROUP_COLOR_CLASSES[colorIndex % GROUP_COLOR_CLASSES.length];
  return (
    <>
      {renderDeviceSlice(
        raw,
        0,
        rhymeStart,
        assonanceRanges,
        alliterationRanges,
      )}
      <mark className={`rounded-sm px-0.5 ${colorClass}`}>
        {renderDeviceSlice(
          raw,
          rhymeStart,
          wordLength,
          assonanceRanges,
          alliterationRanges,
        )}
      </mark>
    </>
  );
}

function getDeviceHighlightsByWordId(
  analysis: TextAnalysis | null,
): Map<string, WordDeviceHighlight[]> {
  const map = new Map<string, WordDeviceHighlight[]>();
  if (!analysis) return map;
  for (const group of analysis.soundDevices) {
    for (const highlight of group.highlights) {
      const entry: WordDeviceHighlight = {
        type: group.type,
        start: highlight.start,
        end: highlight.end,
        phoneme: highlight.phoneme,
      };
      const existing = map.get(highlight.wordId);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(highlight.wordId, [entry]);
      }
    }
  }
  return map;
}

function getSoundDeviceInfosByWordId(
  analysis: TextAnalysis | null,
): Map<string, WordSoundDeviceInfo[]> {
  const map = new Map<string, WordSoundDeviceInfo[]>();
  if (!analysis) return map;
  const wordById = new Map(analysis.words.map((word) => [word.id, word]));
  const infoByKey = new Map<string, WordSoundDeviceInfo>();
  for (const group of analysis.soundDevices) {
    const soundKey = `${group.type}:${group.matchedPhonemes.join(",")}`;
    for (const wordId of group.wordIds) {
      const partnerWords = group.wordIds
        .filter((partnerId) => partnerId !== wordId)
        .map((partnerId) => wordById.get(partnerId)?.raw)
        .filter((raw): raw is string => typeof raw === "string");
      const key = `${wordId}|${soundKey}`;
      let info = infoByKey.get(key);
      if (!info) {
        info = {
          type: group.type,
          partnerWords: [],
          matchedPhonemes: [...group.matchedPhonemes],
        };
        infoByKey.set(key, info);
        const existing = map.get(wordId);
        if (existing) {
          existing.push(info);
        } else {
          map.set(wordId, [info]);
        }
      }
      for (const partnerWord of partnerWords) {
        if (!info.partnerWords.includes(partnerWord)) {
          info.partnerWords.push(partnerWord);
        }
      }
    }
  }
  return map;
}

interface WordMenuProps {
  word: AnalyzedWord;
  menuRef: RefObject<HTMLDivElement | null>;
  leftOffset: number;
  soundDevicesEnabled: boolean;
  soundDevices: readonly WordSoundDeviceInfo[];
  onReplace: (replacement: string) => void;
  onEstimate: (replacement: string) => void;
  onCancelEstimate: () => void;
  onClose: () => void;
}

function WordMenu({
  word,
  menuRef,
  leftOffset,
  soundDevicesEnabled,
  soundDevices,
  onReplace,
  onEstimate,
  onCancelEstimate,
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
  const [prefixKnown, setPrefixKnown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const manualErrorId = useId();
  const trimmedManual = manualQuery.trim();
  const isEstimated = word.phonSource === "estimated";
  const canReplaceKnown =
    trimmedManual.length > 0 &&
    completionsStatus === "ready" &&
    prefixKnown;
  const canEstimateUnknown =
    trimmedManual.length > 0 &&
    completionsStatus === "ready" &&
    !prefixKnown;

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;

    function getFocusableElements(): HTMLElement[] {
      return Array.from(
        menu!.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (element) =>
          !element.hasAttribute("hidden") &&
          element.getAttribute("aria-hidden") !== "true" &&
          element.getClientRects().length > 0,
      );
    }

    const focusable = getFocusableElements();
    focusable[0]?.focus();

    function handleTabKey(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const elements = getFocusableElements();
      if (elements.length === 0) {
        event.preventDefault();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !menu!.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    menu.addEventListener("keydown", handleTabKey);
    return () => menu.removeEventListener("keydown", handleTabKey);
  }, [menuRef]);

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
    if (isEstimated || trimmedManual.length === 0) {
      setCompletions([]);
      setCompletionsStatus("idle");
      setCompletionsError(null);
      setPrefixKnown(false);
      return;
    }

    const controller = new AbortController();
    setCompletionsStatus("loading");
    setCompletionsError(null);
    setPrefixKnown(false);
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
          setPrefixKnown(data.prefixKnown === true);
          setCompletionsStatus("ready");
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setCompletions([]);
          setPrefixKnown(false);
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
  }, [isEstimated, word.normalized, trimmedManual]);

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmedManual) {
      setManualError("Saisissez un mot à remplacer.");
      inputRef.current?.focus();
      return;
    }
    if (canReplaceKnown) {
      setManualError(null);
      onReplace(trimmedManual);
      return;
    }
    if (completionsStatus === "ready") {
      setManualError(
        "Mot inconnu : utilisez « Estimer la prononciation » ou choisissez une complétion.",
      );
      inputRef.current?.focus();
      return;
    }

    setManualError(null);
    try {
      const response = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: word.normalized,
          prefix: trimmedManual,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, "Impossible de vérifier le mot saisi."),
        );
      }
      const data = payload as SuggestionResult;
      setCompletions(data.completions ?? []);
      setPrefixKnown(data.prefixKnown === true);
      setCompletionsStatus("ready");
      if (data.prefixKnown === true) {
        onReplace(trimmedManual);
        return;
      }
      setManualError(
        "Mot inconnu : utilisez « Estimer la prononciation » ou choisissez une complétion.",
      );
      inputRef.current?.focus();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossible de vérifier le mot saisi.";
      setCompletionsStatus("error");
      setCompletionsError(message);
      setManualError(message);
    }
  }

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Remplacer ${word.raw}`}
      style={{ left: leftOffset }}
      className="absolute z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-stone-200 bg-white p-3 text-left font-normal text-stone-900 shadow-xl dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-base font-semibold tracking-tight">
            {word.raw}
          </p>
          {isEstimated ? (
            <div className="mt-1 space-y-0.5 text-xs text-stone-600 dark:text-stone-300">
              <p>
                Phonétique estimée :{" "}
                <code className="font-mono text-stone-800 dark:text-stone-100">
                  {word.phon}
                </code>
              </p>
              <p>
                Clé de rime estimée :{" "}
                <code className="font-mono text-stone-800 dark:text-stone-100">
                  {word.rhymeKey ?? "—"}
                </code>
              </p>
              <p>
                Prononciation estimée manuellement (~), heuristique à vérifier.
              </p>
            </div>
          ) : word.known ? (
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
              Mot absent du dictionnaire : remplacez-le par un mot connu ou
              estimez explicitement sa prononciation.
            </p>
          )}
          {soundDevicesEnabled ? (
            <div className="mt-2 space-y-1 rounded-lg border border-stone-200 bg-stone-50 p-2 text-xs text-stone-600 dark:border-stone-700 dark:bg-stone-800/70 dark:text-stone-300">
              {soundDevices.length === 0 ? (
                <p>Aucune assonance ou allitération détectée pour ce mot.</p>
              ) : (
                soundDevices.map((device, index) => (
                  <p key={`${device.type}-${index}`}>
                    <span
                      className={
                        device.type === "assonance"
                          ? "font-semibold text-teal-700 dark:text-teal-300"
                          : "font-semibold text-rose-700 dark:text-rose-300"
                      }
                    >
                      {device.type === "assonance"
                        ? "Assonance"
                        : "Allitération"}
                    </span>
                    {device.matchedPhonemes.length > 0 ? (
                      <>
                        {" "}
                        <code className="font-mono text-stone-800 dark:text-stone-100">
                          {device.matchedPhonemes.join(", ")}
                        </code>
                      </>
                    ) : null}
                    {device.partnerWords.length > 0 ? (
                      <>
                        {" — avec "}
                        <span className="font-medium text-stone-800 dark:text-stone-100">
                          « {device.partnerWords.join(" », « ")} »
                        </span>
                      </>
                    ) : null}
                  </p>
                ))
              )}
            </div>
          ) : null}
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
      ) : null}

      {!isEstimated ? (
        <form
          onSubmit={handleManualSubmit}
          noValidate
          className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-700"
        >
          <label
            htmlFor={inputId}
            className="block text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400"
          >
            {word.known
              ? "Saisie manuelle"
              : "Mot de référence (homonyme ou mot connu)"}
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
              {canReplaceKnown ? (
                <p className="text-xs text-stone-600 dark:text-stone-300">
                  Mot connu : cliquez sur « Remplacer » ou sur une complétion.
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
              {canEstimateUnknown ? (
                <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 dark:border-amber-700 dark:bg-amber-950/40">
                  <p className="text-xs leading-5 text-amber-900 dark:text-amber-100">
                    Mot inconnu : aucune substitution automatique. Vous pouvez
                    choisir une complétion ou demander explicitement une
                    estimation heuristique.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setManualError(null);
                      onEstimate(trimmedManual);
                    }}
                    title="Estimer la prononciation par une heuristique graphème → phonème simple, à vérifier."
                    className="mt-1.5 inline-flex h-8 items-center justify-center rounded-lg border border-amber-400 bg-white px-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-amber-600 dark:bg-stone-900 dark:text-amber-100 dark:hover:bg-amber-900/50 dark:focus-visible:ring-amber-400"
                  >
                    Estimer la prononciation
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </form>
      ) : null}

      {isEstimated ? (
        <div className="mt-3 border-t border-stone-200 pt-3 dark:border-stone-700">
          <p className="text-xs leading-5 text-amber-800 dark:text-amber-200">
            Le mot est marqué « ~ » : sa prononciation n’a pas été trouvée dans
            le dictionnaire et a été estimée manuellement.
          </p>
          <button
            type="button"
            onClick={onCancelEstimate}
            className="mt-2 inline-flex h-9 items-center justify-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 transition hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700 dark:focus-visible:ring-stone-500"
          >
            Annuler l’estimation
          </button>
        </div>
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
  const [includeWeakRhymes, setIncludeWeakRhymes] = useState(true);
  const [showSoundDevices, setShowSoundDevices] = useState(false);
  const [estimatedWords, setEstimatedWords] = useState<string[]>([]);
  const [estimationOriginals, setEstimationOriginals] = useState<
    Record<string, string>
  >({});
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
    options: {
      scrollToResult?: boolean;
      includeWeakRhymes?: boolean;
      showSoundDevices?: boolean;
      estimatedWords?: readonly string[];
    } = {},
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
        body: JSON.stringify({
          text: value,
          includeWeakRhymes:
            options.includeWeakRhymes ?? includeWeakRhymes,
          showSoundDevices:
            options.showSoundDevices ?? showSoundDevices,
          estimatedWords: options.estimatedWords ?? estimatedWords,
        }),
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
    setEstimatedWords([]);
    setEstimationOriginals({});
    scrollOnResultRef.current = false;
    requestSequence.current += 1;
    setIsAnalyzing(false);
  }

  function handleWeakRhymesToggle(checked: boolean) {
    setIncludeWeakRhymes(checked);
    if (analysis && text.trim()) {
      void runAnalysis(text, {
        includeWeakRhymes: checked,
        estimatedWords,
      });
    }
  }

  function handleSoundDevicesToggle(checked: boolean) {
    setShowSoundDevices(checked);
    if (analysis && text.trim()) {
      void runAnalysis(text, {
        showSoundDevices: checked,
        estimatedWords,
      });
    }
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

  function handleEstimate(replacement: string) {
    if (!analysis || !activeWord) return;
    const trimmed = replacement.trim();
    if (!trimmed) return;
    const key = normalizeWord(trimmed);
    const nextEstimatedWords = estimatedWords.includes(key)
      ? estimatedWords
      : [...estimatedWords, key];
    const nextOriginals = { ...estimationOriginals };
    if (!(key in nextOriginals)) {
      nextOriginals[key] = activeWord.raw;
    }
    const nextText = `${text.slice(0, activeWord.start)}${trimmed}${text.slice(activeWord.end)}`;
    setText(nextText);
    setEstimatedWords(nextEstimatedWords);
    setEstimationOriginals(nextOriginals);
    setActiveWordId(null);
    void runAnalysis(nextText, { estimatedWords: nextEstimatedWords });
  }

  function handleCancelEstimate() {
    if (!analysis || !activeWord || activeWord.phonSource !== "estimated") {
      return;
    }
    const key = activeWord.normalized;
    const originalRaw = estimationOriginals[key] ?? activeWord.raw;
    const nextEstimatedWords = estimatedWords.filter(
      (estimatedWord) => estimatedWord !== key,
    );
    const nextOriginals = { ...estimationOriginals };
    delete nextOriginals[key];
    const nextText = `${text.slice(0, activeWord.start)}${originalRaw}${text.slice(activeWord.end)}`;
    setText(nextText);
    setEstimatedWords(nextEstimatedWords);
    setEstimationOriginals(nextOriginals);
    setActiveWordId(null);
    void runAnalysis(nextText, { estimatedWords: nextEstimatedWords });
  }

  const deviceHighlightsByWordId = getDeviceHighlightsByWordId(analysis);
  const soundDeviceInfosByWordId = getSoundDeviceInfosByWordId(analysis);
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
            {renderWordWithDevices(
              word,
              deviceHighlightsByWordId.get(word.id),
            )}
            {word.phonSource === "estimated" ? (
              <>
                <span
                  aria-hidden="true"
                  title="Prononciation estimée manuellement (G2P heuristique) — à vérifier."
                  className="ml-0.5 align-super text-xs font-semibold text-amber-700 dark:text-amber-300"
                >
                  ~
                </span>
                <span className="sr-only">
                  {" "}
                  (prononciation estimée manuellement, à vérifier)
                </span>
              </>
            ) : !word.known ? (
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
              soundDevicesEnabled={showSoundDevices}
              soundDevices={soundDeviceInfosByWordId.get(word.id) ?? []}
              onReplace={handleReplace}
              onEstimate={handleEstimate}
              onCancelEstimate={handleCancelEstimate}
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
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700 dark:border-stone-700 dark:bg-stone-800/70 dark:text-stone-200">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeWeakRhymes}
                disabled={isAnalyzing}
                onChange={(event) =>
                  handleWeakRhymesToggle(event.target.checked)
                }
                className="h-4 w-4 rounded border-stone-400 accent-stone-900 dark:border-stone-500 dark:accent-stone-100"
              />
              <span>Afficher les rimes pauvres</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showSoundDevices}
                disabled={isAnalyzing}
                onChange={(event) =>
                  handleSoundDevicesToggle(event.target.checked)
                }
                className="h-4 w-4 rounded border-stone-400 accent-stone-900 dark:border-stone-500 dark:accent-stone-100"
              />
              <span>Assonances et allitérations</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-5 text-stone-500 dark:text-stone-400">
              Les mots absents du dictionnaire sont signalés par « ? » ; une
              estimation explicite est marquée « ~ ».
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

          {showSoundDevices ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-stone-200 bg-stone-50 px-4 py-2 text-xs text-stone-600 dark:border-stone-700 dark:bg-stone-800/50 dark:text-stone-300 sm:px-6">
              <p className="w-full font-medium text-stone-700 dark:text-stone-200">
                Rime = fond coloré · Assonance = pointillés turquoise sur les
                voyelles concernées · Allitération = barre rose sous les
                consonnes concernées
              </p>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={ASSONANCE_UNDERLINE_CLASS}
                  title={ASSONANCE_DEVICE_TITLE}
                >
                  Assonance
                </span>
                <span>— pointillés turquoise, ≥ 1 voyelle commune</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={ALLITERATION_UNDERLINE_CLASS}
                  title={ALLITERATION_DEVICE_TITLE}
                >
                  Allitération
                </span>
                <span>— barre rose, consonne d’attaque ou suivante</span>
              </span>
              {analysis.soundDevices.length === 0 ? (
                <span>Aucune assonance ou allitération détectée.</span>
              ) : null}
            </div>
          ) : null}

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
