"use client";

import { useState } from "react";
import { tokenizePhonemes } from "../lib/phonetics";
import {
  formatFrequency,
  formatSyllables,
  groupRhymeMatches,
  sortRhymeMatchesBySelection,
} from "../lib/presentation";
import type {
  RhymeMatch,
  RhymeMode,
  RhymeSearchResult,
} from "../lib/rhyme-engine";

function MatchDescription({ match, mode }: { match: RhymeMatch; mode: RhymeMode }) {
  if (mode === "rimes") {
    return (
      <>
        Rime <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>
      </>
    );
  }
  if (mode === "assonances") {
    return (
      <>
        Voyelles communes <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>
      </>
    );
  }
  return (
    <>
      Consonnes communes <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>
    </>
  );
}

const PHONEME_BUTTON_CLASS =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900";

const SELECTED_PHONEME_CLASS =
  "border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950";

const UNSELECTED_PHONEME_CLASS =
  "border-stone-300 bg-white text-stone-700 hover:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800";

export function RhymeResultsList({ result }: { result: RhymeSearchResult }) {
  const [selectedIndices, setSelectedIndices] = useState<ReadonlySet<number>>(
    () => new Set(),
  );
  const targetPhon = result.targetPhon ?? "";
  const targetPhonemes = targetPhon ? tokenizePhonemes(targetPhon) : [];
  const sortedMatches = sortRhymeMatchesBySelection(
    result.results,
    targetPhon,
    selectedIndices,
  );
  const groupedResults = groupRhymeMatches(sortedMatches);

  function togglePhoneme(index: number) {
    setSelectedIndices((previous) => {
      const next = new Set(previous);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  }

  return (
    <>
      {targetPhonemes.length > 0 ? (
        <div className="border-b border-stone-200 bg-stone-100/80 px-4 py-4 dark:border-stone-800 dark:bg-stone-800/50 sm:px-6">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
              Mot cible
            </span>
            <span className="break-words text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              {result.normalizedQuery}
            </span>
            <span className="font-mono text-sm text-stone-600 dark:text-stone-300">
              {targetPhon}
            </span>
          </div>
          <div
            role="group"
            aria-label="Phonèmes du mot cible"
            className="mt-2 flex flex-wrap items-center gap-1.5"
          >
            {targetPhonemes.map((phoneme, index) => {
              const isSelected = selectedIndices.has(index);
              const positionFromEnd = targetPhonemes.length - index;
              return (
                <button
                  key={`${index}-${phoneme}`}
                  type="button"
                  aria-pressed={isSelected}
                  title={`${phoneme} — position ${positionFromEnd} depuis la fin`}
                  onClick={() => togglePhoneme(index)}
                  className={`${PHONEME_BUTTON_CLASS} ${
                    isSelected ? SELECTED_PHONEME_CLASS : UNSELECTED_PHONEME_CLASS
                  }`}
                >
                  {phoneme}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {groupedResults.map(({ match, count, otherWords }) => (
          <li
            key={`${match.phon}-${match.word}`}
            className="grid gap-2 px-4 py-4 transition hover:bg-stone-50/70 dark:hover:bg-stone-800/50 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-6"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="break-words text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  {match.word}
                </p>
                {count > 1 ? (
                  <span
                    title={`${count} graphies partagent cette prononciation`}
                    className="inline-flex items-center rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium tabular-nums text-stone-600 dark:bg-stone-800 dark:text-stone-300"
                  >
                    ×{count}
                  </span>
                ) : null}
                <p className="text-sm text-stone-600 dark:text-stone-300">
                  <MatchDescription match={match} mode={result.mode} />
                </p>
              </div>
              <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                <span className="font-mono text-stone-600 dark:text-stone-400">{match.phon}</span>
                <span aria-hidden="true" className="px-1.5">
                  ·
                </span>
                {formatSyllables(match.syllables)}
              </p>
              {count > 1 ? (
                <p
                  className="mt-1 text-xs leading-5 text-stone-500 dark:text-stone-400"
                  title={otherWords.join(", ")}
                >
                  Autres graphies : {otherWords.join(", ")}
                </p>
              ) : null}
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[0.6875rem] uppercase tracking-wide text-stone-400 dark:text-stone-400">Fréquence</p>
              <p className="text-sm font-medium tabular-nums text-stone-700 dark:text-stone-200">
                {formatFrequency(match.frequency)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
