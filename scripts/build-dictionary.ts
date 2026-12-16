import { fileURLToPath } from "node:url";
import { buildDictionaryFiles } from "./build-dictionary-lib";

async function main() {
  const dataDir = fileURLToPath(new URL("../data", import.meta.url));
  const outcome = await buildDictionaryFiles({ dataDir });

  if (outcome.status === "skipped-existing") {
    console.log(
      `TSV absent et dictionnaire déjà généré : ${outcome.outputPath} est conservé sans modification.`,
    );
    return;
  }

  const { stats } = outcome;
  if (outcome.status === "built-from-tsv") {
    console.log("Dictionnaire généré depuis data/lexique.tsv.");
  } else {
    console.log(
      "TSV absent : dictionnaire généré depuis le dictionnaire de démonstration (source : demo).",
    );
  }
  console.log(
    `Lignes lues : ${stats.totalRows} | invalides : ${stats.invalidRows} | filtrées : ${stats.filteredRows} | doublons stricts fusionnés : ${stats.duplicateRows} | entrées finales : ${stats.entries}`,
  );
  console.log(`Fichier écrit : ${outcome.outputPath}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Erreur : ${message}`);
  process.exitCode = 1;
});
