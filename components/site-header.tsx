import Link from "next/link";

export type SiteSection = "dictionnaire" | "analyseur" | "freestyle" | "blitz";

const NAV_ITEMS: ReadonlyArray<{
  key: SiteSection;
  href: string;
  label: string;
}> = [
  { key: "dictionnaire", href: "/", label: "Dictionnaire" },
  { key: "analyseur", href: "/analyseur", label: "Analyseur" },
  { key: "freestyle", href: "/freestyle", label: "Freestyle" },
  { key: "blitz", href: "/blitz", label: "Blitz" },
];

export function SiteHeader({
  active,
  isDemo,
}: {
  active: SiteSection;
  isDemo: boolean;
}) {
  return (
    <header className="border-b border-stone-200 bg-white/80 dark:border-stone-800 dark:bg-stone-950/85">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <span className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
            MuseRhyme
          </span>
          <nav aria-label="Navigation principale">
            <ul className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-stone-800 dark:bg-stone-900">
              {NAV_ITEMS.map((item) => {
                const isActive = item.key === active;
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-900 ${
                        isActive
                          ? "bg-stone-900 text-white shadow-sm dark:bg-stone-100 dark:text-stone-950"
                          : "text-stone-600 hover:bg-white hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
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
  );
}
