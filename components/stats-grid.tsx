import { formatNumber } from "../lib/presentation";
import type { DictionaryStats } from "../lib/dictionary-stats";

export function StatsGrid({ stats }: { stats: DictionaryStats }) {
  const items = [
    { label: "Mots", value: stats.words, hint: "graphies distinctes" },
    { label: "Terminaisons", value: stats.endings, hint: "phonétiques distinctes" },
    { label: "Voyelles", value: stats.vowels, hint: "phonèmes distincts" },
    { label: "Consonnes", value: stats.consonants, hint: "phonèmes distincts" },
  ];

  return (
    <section aria-labelledby="stats-title">
      <h2 id="stats-title" className="text-sm font-medium text-stone-700 dark:text-stone-200">
        Le dictionnaire en chiffres
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm dark:border-stone-800 dark:bg-stone-900"
          >
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500 dark:text-stone-400">
              {item.label}
            </dt>
            <dd className="mt-1">
              <span className="block text-2xl font-semibold tabular-nums tracking-tight text-stone-900 dark:text-stone-100">
                {formatNumber(item.value)}
              </span>
              <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400">
                {item.hint}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
