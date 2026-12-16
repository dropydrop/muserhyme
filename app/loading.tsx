export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white/80 dark:border-stone-800 dark:bg-stone-950/85">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              MuseRhyme
            </span>
            <span className="text-sm text-stone-500 dark:text-stone-400">
              Dictionnaire de rimes
            </span>
          </div>
        </div>
      </header>

      <main
        aria-busy="true"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10"
      >
        <span className="sr-only">Chargement du dictionnaire et des résultats…</span>

        <div aria-hidden="true" className="space-y-6">
          <div className="space-y-3">
            <div className="h-8 w-72 max-w-full animate-pulse rounded-lg bg-stone-200 dark:bg-stone-800" />
            <div className="h-4 w-full max-w-xl animate-pulse rounded bg-stone-200 dark:bg-stone-800" />
          </div>
          <div className="h-44 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
          <div className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
            <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
            <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
            <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900" />
          </div>
        </div>
      </main>
    </div>
  );
}
