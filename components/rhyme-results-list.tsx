"use client";

import { useState, type ReactNode } from "react";
import { tokenizePhonemes } from "../lib/phonetics";
import {
  formatNumber,
  formatSyllables,
  groupRhymeMatches,
  sortRhymeMatchesBySelection,
} from "../lib/presentation";
import type { RhymeMode, RhymeSearchResult } from "../lib/rhyme-engine";

function renderPhonWithMatch(
  phon: string,
  matched: string,
  mode: RhymeMode,
): ReactNode {
  const phonemes = tokenizePhonemes(phon);
  const matchedPhonemes = tokenizePhonemes(matched);
  const highlighted = new Array<boolean>(phonemes.length).fill(false);

  if (
    mode === "rimes" &&
    matched.length > 0 &&
    phon.endsWith(matched) &&
    matchedPhonemes.length <= phonemes.length
  ) {
    for (let index = phonemes.length - matchedPhonemes.length; index < phonemes.length; index += 1) {
      highlighted[index] = true;
    }
  } else {
    let matchedIndex = 0;
    for (
      let index = 0;
      index < phonemes.length && matchedIndex < matchedPhonemes.length;
      index += 1
    ) {
      if (phonemes[index] === matchedPhonemes[matchedIndex]) {
        highlighted[index] = true;
        matchedIndex += 1;
      }
    }
  }

  return phonemes.map((symbol, index) =>
    highlighted[index] ? (
      <strong
        key={`${index}-${symbol}`}
        className="font-semibold text-stone-900 dark:text-stone-100"
      >
        {symbol}
      </strong>
    ) : (
      <span key={`${index}-${symbol}`}>{symbol}</span>
    ),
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
  const resultLabel = result.total > 1 ? "résultats" : "résultat";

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
      <div className="border-b border-stone-200 bg-stone-100/80 px-4 py-4 dark:border-stone-800 dark:bg-stone-800/50 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              {result.normalizedQuery}
            </p>
            {targetPhonemes.length > 0 ? (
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
            ) : null}
          </div>
          <p className="shrink-0 text-sm text-stone-500 dark:text-stone-400">
            {formatNumber(result.total)} {resultLabel}
          </p>
        </div>
      </div>

      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {groupedResults.map(({ match, count, otherWords }) => (
          <li
            key={`${match.phon}-${match.word}`}
            className="px-4 py-4 transition hover:bg-stone-50/70 dark:hover:bg-stone-800/50 sm:px-6"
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
              </div>
              <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                <span className="font-mono text-stone-600 dark:text-stone-400">
                  {renderPhonWithMatch(match.phon, match.matched, result.mode)}
                </span>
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
                  Homonymes : {otherWords.join(", ")}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
