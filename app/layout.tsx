import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MuseRhyme — Dictionnaire de rimes français",
  description:
    "Trouvez des mots qui riment en français : rimes phonologiques, assonances et allitérations, avec filtre de syllabes sur les rimes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased dark:bg-stone-950 dark:text-stone-100">
        {children}
      </body>
    </html>
  );
}
