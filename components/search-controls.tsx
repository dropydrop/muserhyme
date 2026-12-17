"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { RhymeGender, RhymeMode } from "../lib/rhyme-engine";
import {
  RHYME_GENDER_LABELS,
  RHYME_GENDERS,
  RHYME_MODE_HINTS,
  RHYME_MODE_LABELS,
  RHYME_MODES,
  SYLLABLE_VALUES,
  buildSearchUrl,
} from "../lib/presentation";

interface SearchControlsProps {
  initialQuery: string;
  initialMode: RhymeMode;
  initialSyllables: number | null;
  initialGender: RhymeGender | null;
  initialClassical: boolean;
}

export function SearchControls({
  initialQuery,
  initialMode,
  initialSyllables,
  initialGender,
  initialClassical,
}: SearchControlsProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<RhymeMode>(initialMode);
  const [syllables, setSyllables] = useState<number | null>(initialSyllables);
  const [gender, setGender] = useState<RhymeGender | null>(initialGender);
  const [classical, setClassical] = useState(initialClassical);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const syllablesId = useId();
  const genderId = useId();
  const genderHelpId = useId();
  const classicalHelpId = useId();

  function navigate(
    nextQuery: string,
    nextMode: RhymeMode,
    nextSyllables: number | null,
    nextGender: RhymeGender | null,
    nextClassical: boolean,
  ) {
    const href = buildSearchUrl({
      query: nextQuery,
      mode: nextMode,
      syllables: nextSyllables,
      gender: nextGender,
      classical: nextClassical,
    });
    startTransition(() => {
      router.push(href, { scroll: false });
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) {
      setError("Saisissez un mot à rechercher.");
      inputRef.current?.focus();
      return;
    }
    setError(null);
    navigate(query, mode, syllables, gender, classical);
  }

  function handleModeChange(nextMode: RhymeMode) {
    const nextSyllables = nextMode === "rimes" ? syllables : null;
    const nextClassical = nextMode === "rimes" ? classical : false;
    setMode(nextMode);
    setSyllables(nextSyllables);
    setClassical(nextClassical);
    if (query.trim()) {
      setError(null);
      navigate(query, nextMode, nextSyllables, gender, nextClassical);
    }
  }

  function handleSyllablesChange(value: string) {
    const nextSyllables = value === "" ? null : Number(value);
    setSyllables(nextSyllables);
    if (query.trim()) {
      setError(null);
      navigate(query, mode, nextSyllables, gender, classical);
    }
  }

  function handleGenderChange(value: string) {
    const nextGender: RhymeGender | null =
      value === "feminine" || value === "masculine" ? value : null;
    setGender(nextGender);
    if (query.trim()) {
      setError(null);
      navigate(query, mode, syllables, nextGender, classical);
    }
  }

  function handleClassicalChange(checked: boolean) {
    setClassical(checked);
    if (query.trim()) {
      setError(null);
      navigate(query, mode, syllables, gender, checked);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-busy={isPending}
      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900 sm:p-6"
    >
      <div className="flex flex-col gap-5">
        <div>
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-sm font-medium text-stone-800 dark:text-stone-200"
          >
            Mot à rechercher
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              ref={inputRef}
              id={inputId}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Ex. amour, bonjour, café…"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              enterKeyHint="search"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="h-12 w-full flex-1 rounded-xl border border-stone-300 bg-white px-4 text-base text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-200 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:focus:border-stone-500 dark:focus-visible:ring-stone-600"
            />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300 dark:focus-visible:ring-stone-100 dark:focus-visible:ring-offset-stone-900"
            >
              {isPending ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white dark:border-stone-900/30 dark:border-t-stone-900"
                />
              ) : null}
              {isPending ? "Recherche…" : "Rechercher"}
            </button>
          </div>
          {error ? (
            <p id={errorId} role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-end">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-stone-800 dark:text-stone-200">
              Type de rime
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {RHYME_MODES.map((option) => (
                <label key={option} className="relative block cursor-pointer">
                  <input
                    type="radio"
                    name="mode"
                    value={option}
                    checked={mode === option}
                    onChange={() => handleModeChange(option)}
                    className="peer sr-only"
                  />
                  <span className="flex h-full flex-col rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-stone-800 transition hover:border-stone-300 peer-checked:border-stone-900 peer-checked:bg-stone-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-stone-400 peer-focus-visible:ring-offset-2 dark:border-stone-700 dark:bg-stone-950/60 dark:text-stone-200 dark:hover:border-stone-600 dark:peer-checked:border-stone-100 dark:peer-checked:bg-stone-100 dark:peer-checked:text-stone-950 dark:peer-focus-visible:ring-stone-500 dark:peer-focus-visible:ring-offset-stone-900">
                    <span className="text-sm font-semibold">
                      {RHYME_MODE_LABELS[option]}
                    </span>
                    <span className="mt-0.5 text-xs leading-snug opacity-70 dark:opacity-100">
                      {RHYME_MODE_HINTS[option]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor={syllablesId}
              className="mb-1.5 block text-sm font-medium text-stone-800 dark:text-stone-200"
            >
              Syllabes de la rime
            </label>
            <select
              id={syllablesId}
              value={syllables === null ? "" : String(syllables)}
              disabled={mode !== "rimes"}
              onChange={(event) => handleSyllablesChange(event.target.value)}
              className="h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 shadow-sm outline-none transition focus:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-200 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:focus:border-stone-500 dark:focus-visible:ring-stone-600 dark:disabled:bg-stone-900 dark:disabled:text-stone-500"
            >
              {mode === "rimes" ? (
                <>
                  <option value="">Toutes</option>
                  {SYLLABLE_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {value} syllabe{value > 1 ? "s" : ""}
                    </option>
                  ))}
                </>
              ) : (
                <option value="">Non applicable</option>
              )}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
          <div>
            <label
              htmlFor={genderId}
              className="mb-1.5 block text-sm font-medium text-stone-800 dark:text-stone-200"
            >
              Genre de la rime
            </label>
            <select
              id={genderId}
              value={gender ?? ""}
              aria-describedby={genderHelpId}
              onChange={(event) => handleGenderChange(event.target.value)}
              className="h-12 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-900 shadow-sm outline-none transition focus:border-stone-500 focus-visible:ring-2 focus-visible:ring-stone-200 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:focus:border-stone-500 dark:focus-visible:ring-stone-600"
            >
              <option value="">Tous</option>
              {RHYME_GENDERS.map((option) => (
                <option key={option} value={option}>
                  {RHYME_GENDER_LABELS[option]}
                </option>
              ))}
            </select>
            <p
              id={genderHelpId}
              className="mt-1 text-xs leading-5 text-stone-500 dark:text-stone-400"
            >
              Féminin = se termine par un e muet ; Masculin = sinon.
            </p>
          </div>

          <div className="sm:pt-1">
            <label
              className={`flex items-start gap-2.5 ${
                mode !== "rimes"
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer"
              }`}
            >
              <input
                type="checkbox"
                checked={classical}
                disabled={mode !== "rimes"}
                aria-describedby={classicalHelpId}
                onChange={(event) => handleClassicalChange(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-stone-900 accent-stone-900 focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-600 dark:accent-stone-100 dark:focus-visible:ring-stone-500"
              />
              <span>
                <span className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  Rimes classiques
                </span>
                <span
                  id={classicalHelpId}
                  className="mt-0.5 block text-xs leading-5 text-stone-500 dark:text-stone-400"
                >
                  Rimes classiques — exige l'alternance masculin/féminin (une rime
                  masculine appelle une rime féminine et inversement). Prioritaire
                  sur le filtre de genre.
                </span>
                {mode !== "rimes" ? (
                  <span className="mt-0.5 block text-xs font-medium text-stone-500 dark:text-stone-400">
                    Non applicable en Assonances et Allitérations.
                  </span>
                ) : null}
              </span>
            </label>
          </div>
        </div>

        <p aria-live="polite" className="sr-only">
          {isPending ? "Recherche en cours…" : ""}
        </p>
      </div>
    </form>
  );
}
