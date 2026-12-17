import { SearchControls } from "../components/search-controls";
import { ResultsPanel } from "../components/results-panel";
import { StatsGrid } from "../components/stats-grid";
import { loadDictionary } from "../lib/dictionary";
import { getDictionaryStats } from "../lib/dictionary-stats";
import { RHYME_MODES } from "../lib/presentation";
import {
  searchRhymes,
  type RhymeGender,
  type RhymeMode,
} from "../lib/rhyme-engine";

type RawSearchParams = Record<string, string | string[] | undefined>;

function getFirstValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return typeof value === "string" ? value : null;
}

function parseMode(value: string | null): RhymeMode {
  return RHYME_MODES.find((mode) => mode === value) ?? "rimes";
}

function parseSyllables(value: string | null): number | null {
  if (value === null || !/^[1-5]$/.test(value)) return null;
  return Number(value);
}

function parsePage(value: string | null): number {
  if (value === null || !/^\d+$/.test(value)) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function parseGender(value: string | null): RhymeGender | null {
  if (value === "feminin") return "feminine";
  if (value === "masculin") return "masculine";
  return null;
}

function parseClassical(value: string | null): boolean {
  return value === "1";
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const query = (getFirstValue(params.mot) ?? "").trim();
  const mode = parseMode(getFirstValue(params.mode));
  const syllables =
    mode === "rimes" ? parseSyllables(getFirstValue(params.syllabes)) : null;
  const gender = parseGender(getFirstValue(params.genre));
  const classical =
    mode === "rimes" && parseClassical(getFirstValue(params.classique));
  const page = parsePage(getFirstValue(params.page));

  const dictionary = await loadDictionary();
  const stats = getDictionaryStats(dictionary.entries);
  const result =
    query.length > 0
      ? searchRhymes(dictionary.entries, query, {
          mode,
          syllables,
          gender,
          classical,
          page,
        })
      : null;
  const isDemo = dictionary.source === "demo";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white/80 dark:border-stone-800 dark:bg-stone-950/85">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              MuseRhyme
            </span>
            <span className="text-sm text-stone-500 dark:text-stone-400">
              Dictionnaire de rimes
            </span>
          </div>
          <span
            className={
              isDemo
                ? "inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
                : "inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-600 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300"
            }
          >
            <span
              aria-hidden="true"
              className={
                isDemo
                  ? "h-1.5 w-1.5 rounded-full bg-amber-500"
                  : "h-1.5 w-1.5 rounded-full bg-emerald-500"
              }
            />
            Source : {isDemo ? "démo" : "Lexique 3"}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 sm:text-3xl">
            Trouvez des rimes en français.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 dark:text-stone-300 sm:text-base">
            Rimes phonologiques, assonances ou allitérations : explorez le lexique à partir
            d’un mot. Le filtre de syllabes s’applique aux rimes.
          </p>
        </div>

        {isDemo ? (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
          >
            {`Vous consultez le dictionnaire de démonstration (${dictionary.entries.length} entrées). Le dictionnaire complet Lexique 3 n’est pas chargé : les résultats sont limités.`}
          </div>
        ) : null}

        <SearchControls
          key={`${query}|${mode}|${syllables ?? ""}|${gender ?? ""}|${classical ? "1" : "0"}`}
          initialQuery={query}
          initialMode={mode}
          initialSyllables={syllables}
          initialGender={gender}
          initialClassical={classical}
        />

        <ResultsPanel result={result} />

        <StatsGrid stats={stats} />
      </main>

      <footer className="border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto w-full max-w-5xl px-4 py-5 text-xs text-stone-500 dark:text-stone-400 sm:px-6">
          MuseRhyme · Dictionnaire de rimes français · Source des prononciations :{" "}
          {isDemo ? "démo" : "Lexique 3"}
        </div>
      </footer>
    </div>
  );
}
