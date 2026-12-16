import Link from "next/link";
import type { ReactNode } from "react";
import type { RhymeMatch, RhymeMode, RhymeSearchResult } from "../lib/rhyme-engine";
import {
  RHYME_MODE_LABELS,
  RHYME_MODES,
  buildSearchUrl,
  formatFrequency,
  formatNumber,
  formatSyllables,
} from "../lib/presentation";
import { Pagination } from "./pagination";

const SECONDARY_LINK_CLASS =
  "inline-flex h-10 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900";

const EXAMPLES: ReadonlyArray<{ query: string; mode: RhymeMode }> = [
  { query: "amour", mode: "assonances" },
  { query: "bonjour", mode: "lettres" },
  { query: "soleil", mode: "alliterations" },
];

function formatLetterCount(count: number): string {
  return `${count} lettre${count > 1 ? "s" : ""}`;
}

function MatchDescription({ match, mode }: { match: RhymeMatch; mode: RhymeMode }) {
  if (mode === "lettres") {
    const length = match.suffixLength ?? Array.from(match.matched).length;
    return (
      <>
        Suffixe commun <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>{" "}
        <span className="text-stone-500 dark:text-stone-400">({formatLetterCount(length)})</span>
      </>
    );
  }
  if (mode === "assonances") {
    return (
      <>
        Voyelle finale <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>
      </>
    );
  }
  return (
    <>
      Phonème initial <code className="rounded-md bg-stone-100 px-1.5 py-0.5 font-mono font-semibold text-stone-900 dark:bg-stone-800 dark:text-stone-100">{match.matched}</code>
    </>
  );
}

function StateShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="p-6 sm:p-8">
      <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">{title}</h2>
      <div className="mt-2 max-w-2xl space-y-4 text-sm leading-6 text-stone-600 dark:text-stone-300">{children}</div>
    </div>
  );
}

function AlternativeModeLinks({
  query,
  mode,
  syllables,
}: {
  query: string;
  mode: RhymeMode;
  syllables: number | null;
}) {
  const alternatives = RHYME_MODES.filter((candidate) => candidate !== mode);
  if (alternatives.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {alternatives.map((alternative) => (
        <Link
          key={alternative}
          href={buildSearchUrl({ query, mode: alternative, syllables })}
          className={SECONDARY_LINK_CLASS}
        >
          Essayer le mode {RHYME_MODE_LABELS[alternative]}
        </Link>
      ))}
    </div>
  );
}

export function ResultsPanel({ result }: { result: RhymeSearchResult | null }) {
  if (result === null) {
    return (
      <section
        aria-label="Résultats de recherche"
        className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="p-6 sm:p-8">
          <h2 className="text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Trouvez des mots qui riment
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 dark:text-stone-300">
            Saisissez un mot et choisissez un type de rime. Les résultats sont classés par
            pertinence puis par fréquence d’usage, en diversifiant les familles de mots.
          </p>

          <div className="mt-6">
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
              Exemples
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <Link
                  key={`${example.query}-${example.mode}`}
                  href={buildSearchUrl(example)}
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-800 transition hover:border-stone-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:border-stone-600 dark:hover:bg-stone-700 dark:focus-visible:ring-stone-500"
                >
                  <span className="font-medium">{example.query}</span>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    {RHYME_MODE_LABELS[example.mode]}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm leading-6 text-stone-600 dark:border-stone-800 dark:bg-stone-950/60 dark:text-stone-300">
            <p>
              <span className="font-medium text-stone-800 dark:text-stone-100">Lettres</span> : terminaisons
              écrites communes. <span className="font-medium text-stone-800 dark:text-stone-100">Assonances</span> :
              même dernière voyelle phonétique, avec priorité à la même finale phonétique.{" "}
              <span className="font-medium text-stone-800 dark:text-stone-100">Allitérations</span> : même phonème
              initial, voyelles et semi-voyelles comprises.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (result.status === "empty_query" || result.normalizedQuery.length === 0) {
    return (
      <section
        aria-label="Résultats de recherche"
        className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
      >
        <StateShell title="Saisissez un mot">
          <p>Indiquez un mot à rechercher pour afficher des rimes.</p>
        </StateShell>
      </section>
    );
  }

  if (result.status === "phonetics_unavailable") {
    return (
      <section
        aria-label="Résultats de recherche"
        className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
      >
        <StateShell title="Prononciation indisponible">
          <p>
            Le mot « <strong className="font-semibold text-stone-800 dark:text-stone-100">{result.normalizedQuery}</strong>{" "}
            » est absent du dictionnaire. Le mode {RHYME_MODE_LABELS[result.mode]} s’appuie sur la
            prononciation fournie par Lexique 3 : aucune transcription n’est inventée.
          </p>
          <p>Vous pouvez tout de même chercher des terminaisons écrites à partir de son orthographe.</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={buildSearchUrl({
                query: result.normalizedQuery,
                mode: "lettres",
                syllables: result.syllableFilter,
              })}
              className={SECONDARY_LINK_CLASS}
            >
              Rechercher en mode Lettres
            </Link>
          </div>
        </StateShell>
      </section>
    );
  }

  if (result.status === "no_key") {
    const explanation =
      result.mode === "assonances"
        ? "ne contient aucune voyelle phonétique exploitable"
        : "ne contient aucun phonème initial exploitable";
    return (
      <section
        aria-label="Résultats de recherche"
        className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
      >
        <StateShell title="Aucune clé phonétique pour ce mot">
          <p>
            Le mot «{" "}
            <strong className="font-semibold text-stone-800 dark:text-stone-100">{result.normalizedQuery}</strong> »{" "}
            {explanation}. Le mode {RHYME_MODE_LABELS[result.mode]} ne peut donc pas être calculé
            pour cette requête.
          </p>
          <AlternativeModeLinks
            query={result.normalizedQuery}
            mode={result.mode}
            syllables={result.syllableFilter}
          />
        </StateShell>
      </section>
    );
  }

  if (result.total === 0) {
    return (
      <section
        aria-label="Résultats de recherche"
        className="rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
      >
        <StateShell title="Aucun résultat">
          <p>
            Aucun mot ne correspond à «{" "}
            <strong className="font-semibold text-stone-800 dark:text-stone-100">{result.normalizedQuery}</strong> » en
            mode {RHYME_MODE_LABELS[result.mode]}
            {result.syllableFilter !== null
              ? ` avec ${formatSyllables(result.syllableFilter)}`
              : ""}
            .
          </p>
          <p>
            {result.syllableFilter !== null
              ? "Essayez en retirant le filtre de syllabes, ou changez de type de rime."
              : "Essayez un autre type de rime ou une autre requête."}
          </p>
          <div className="flex flex-wrap gap-2">
            {result.syllableFilter !== null ? (
              <Link
                href={buildSearchUrl({
                  query: result.normalizedQuery,
                  mode: result.mode,
                  syllables: null,
                })}
                className={SECONDARY_LINK_CLASS}
              >
                Retirer le filtre de syllabes
              </Link>
            ) : null}
            <AlternativeModeLinks
              query={result.normalizedQuery}
              mode={result.mode}
              syllables={result.syllableFilter}
            />
          </div>
        </StateShell>
      </section>
    );
  }

  const resultLabel = result.total > 1 ? "résultats" : "résultat";
  const filterLabel =
    result.syllableFilter === null
      ? "Toutes les syllabes"
      : formatSyllables(result.syllableFilter);

  return (
    <section
      aria-label="Résultats de recherche"
      className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="border-b border-stone-200 px-4 py-4 dark:border-stone-800 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            Résultats pour « {result.normalizedQuery} »
          </h2>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {formatNumber(result.total)} {resultLabel}
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-stone-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-stone-100 dark:text-stone-900">
            {RHYME_MODE_LABELS[result.mode]}
          </span>
          <span className="inline-flex items-center rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600 dark:bg-stone-800 dark:text-stone-300">
            {filterLabel}
          </span>
        </div>
      </div>

      <ul className="divide-y divide-stone-100 dark:divide-stone-800">
        {result.results.map((match) => (
          <li
            key={`${match.word}-${match.phon}`}
            className="grid gap-2 px-4 py-4 transition hover:bg-stone-50/70 dark:hover:bg-stone-800/50 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:px-6"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="break-words text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  {match.word}
                </p>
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

      {result.totalPages > 1 ? (
        <Pagination
          query={result.normalizedQuery}
          mode={result.mode}
          syllables={result.syllableFilter}
          page={result.page}
          totalPages={result.totalPages}
        />
      ) : null}
    </section>
  );
}
