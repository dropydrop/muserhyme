"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-stone-200 bg-white/80">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-baseline gap-3">
            <span className="text-xl font-semibold tracking-tight text-stone-900">
              MuseRhyme
            </span>
            <span className="text-sm text-stone-500">Dictionnaire de rimes</span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div
          role="alert"
          className="max-w-xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-red-700">Erreur</p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">
            Impossible d’afficher les résultats
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Le dictionnaire n’a pas pu être chargé ou la recherche a échoué. Vérifiez que les
            fichiers de données sont présents, puis réessayez.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-stone-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2"
          >
            Réessayer
          </button>
        </div>
      </main>
    </div>
  );
}
