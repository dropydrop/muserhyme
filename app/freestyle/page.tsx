import type { Metadata } from "next";
import { FreestyleClient } from "../../components/freestyle-client";
import { SiteHeader } from "../../components/site-header";
import { loadDictionary } from "../../lib/dictionary";

export const metadata: Metadata = {
  title: "MuseRhyme — Freestyle",
  description:
    "Entraînez-vous au freestyle : un mot aléatoire toutes les dix secondes, suivi de son partenaire de rime.",
};

export default async function FreestylePage() {
  const dictionary = await loadDictionary();
  const isDemo = dictionary.source === "demo";

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader active="freestyle" isDemo={isDemo} />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-100 sm:text-3xl">
            Freestyle.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 dark:text-stone-300 sm:text-base">
            Un mot toutes les dix secondes, puis son partenaire de rime. Appuyez
            sur « Suivant » ou la barre espace pour repartir sur une nouvelle
            paire.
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

        <FreestyleClient />
      </main>

      <footer className="border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto w-full max-w-5xl px-4 py-5 text-xs text-stone-500 dark:text-stone-400 sm:px-6">
          MuseRhyme · Freestyle · Source des prononciations :{" "}
          {isDemo ? "démo" : "Lexique 3"}
        </div>
      </footer>
    </div>
  );
}
