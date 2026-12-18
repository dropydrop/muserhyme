import type { Metadata } from "next";
import { BlitzClient } from "../../components/blitz-client";
import { SiteHeader } from "../../components/site-header";
import { loadDictionary } from "../../lib/dictionary";

export const metadata: Metadata = {
  title: "MuseRhyme — Blitz",
  description:
    "Trouvez des rimes le plus longtemps possible avant la fin du compte à rebours.",
};

export default async function BlitzPage() {
  const dictionary = await loadDictionary();
  const isDemo = dictionary.source === "demo";

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader active="blitz" isDemo={isDemo} />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 sm:text-3xl">
            Blitz.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 dark:text-stone-300 sm:text-base">
            Trouvez une rime avant la fin du compte à rebours. Chaque rime
            acceptée fait gagner du temps et augmente le score.
          </p>
        </div>

        {isDemo ? (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
          >
            {`Vous consultez le dictionnaire de démonstration (${dictionary.entries.length} entrées). Les tirages sont limités à ce vocabulaire.`}
          </div>
        ) : null}

        <BlitzClient />
      </main>

      <footer className="border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto w-full max-w-5xl px-4 py-5 text-xs text-stone-500 dark:text-stone-400 sm:px-6">
          MuseRhyme · Blitz · Source des prononciations :{" "}
          {isDemo ? "démo" : "Lexique 3"}
        </div>
      </footer>
    </div>
  );
}
