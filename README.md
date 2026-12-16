# MuseRhyme

Dictionnaire de rimes français construit avec Next.js (App Router), TypeScript et Tailwind CSS.

Le projet est en **phase 3** : l'interface MVP est en place et s'appuie sur les fondations, les données et le moteur de rimes (`lib/rhyme-engine.ts`) testés en phases 1 et 2.

## Prérequis

- Node.js 20.9 ou plus récent
- npm

## Installation et lancement

```bash
npm install
npm run dev
```

Ouvrir ensuite http://localhost:3000. Pour vérifier le projet :

```bash
npm test        # tests unitaires
npm run lint    # ESLint
npm run build   # build de production
```

Pour lancer le build de production en local :

```bash
npm run build
npm start
```

## Déploiement sur Vercel

### Prérequis

- Un dépôt GitHub contenant le projet, connecté à Vercel.
- Node.js 20.9 ou plus récent (version compatible avec Next.js 16) ; Vercel utilise une version Node récente par défaut.
- Les fichiers `data/muserhyme-dictionary.json`, `data/muserhyme-dictionary.meta.json` et `data/muserhyme-demo-words.json` versionnés dans Git.
- `data/lexique.tsv` est ignoré par Git et n'est pas nécessaire au déploiement : le dictionnaire JSON commité suffit.

### Étapes

1. Pousser le dépôt sur GitHub.
2. Dans Vercel, importer le dépôt (framework Next.js détecté automatiquement, aucune variable d'environnement requise).
3. Lancer le déploiement : Vercel exécute `npm install` puis `npm run build`.
4. Ouvrir l'URL de déploiement et vérifier l'application.

`next.config.ts` inclut les JSON de `data/` dans le tracing des fonctions serverless et exclut explicitement `data/lexique.tsv` ; le dictionnaire est lu côté serveur avec `fs`. Si le JSON complet est absent ou illisible, l'application bascule automatiquement sur `data/muserhyme-demo-words.json` (source `demo`).

### Vérifications après déploiement

- Recherche simple, par exemple `bonjour` en mode Lettres.
- Les trois modes : Lettres, Assonances et Allitérations.
- Filtre de syllabes (1 à 5) et retrait du filtre.
- Pagination : page suivante/précédente, en conservant la requête et le mode.
- Mot absent en mode phonétique : message `phonetics_unavailable` et passerelle vers Lettres.
- Source affichée : `Lexique 3` en fonctionnement normal (et non `démo`).

## Interface

L'interface est une page unique rendue côté serveur : formulaire de recherche (client), résultats et statistiques (serveur).

- **Recherche** : un mot, un type de rime (`Lettres`, `Assonances`, `Allitérations`) et un filtre facultatif de 1 à 5 syllabes. Changer de mode ou de filtre relance la recherche si un mot est déjà saisi.
- **Résultats** : 50 résultats par page, triés par le moteur. Chaque ligne affiche le mot, la correspondance, la transcription Lexique 3, le nombre de syllabes et la fréquence. Une pagination conserve la requête, le mode et le filtre.
- **Statistiques** : nombre de graphies distinctes, de terminaisons phonétiques distinctes (suite de phonèmes depuis la dernière voyelle incluse), de voyelles distinctes et de consonnes distinctes (les semi-voyelles ne sont comptées ni dans les voyelles ni dans les consonnes).
- **Source** : la page indique `Lexique 3` ou `démo`. En mode démo, un bandeau signale que les résultats sont limités.
- **États** : premier chargement, `phonetics_unavailable` (mot absent du dictionnaire pour un mode phonétique, avec passerelle vers `Lettres`), `no_key` (mot sans clé exploitable pour le mode demandé), aucun résultat et erreur de chargement. Aucune prononciation n'est inventée.

### Thème sombre par défaut

Le thème sombre est appliqué par défaut avec la classe `dark` sur `<html>` (stratégie A : mode sombre forcé, sans bascule ni détection de la préférence système). Les styles `dark:` de Tailwind sont activés par `@custom-variant dark` dans `app/globals.css`. La classe étant rendue côté serveur, il n'y a pas de flash clair au chargement. Les styles clairs de base sont conservés pour permettre un mode clair ultérieur (retrait de la classe `dark` ou ajout d'un sélecteur).

### Paramètres d'URL

La recherche est partageable et actualisable via l'URL :

- `mot` : mot recherché ;
- `mode` : `lettres` (valeur par défaut), `assonances` ou `alliterations` ;
- `syllabes` : entier de 1 à 5 ;
- `page` : numéro de page à partir de 1 (une page hors limites est ramenée à la dernière page disponible par le moteur).

Exemple : `/?mot=amour&mode=assonances&syllabes=2&page=1`.

## Données

Le dictionnaire s'appuie sur Lexique 3. La colonne `phon` est conservée telle quelle : il s'agit de la notation phonologique propre à Lexique 3 (proche de X-SAMPA), pas de l'IPA. Le nombre de syllabes vient de la colonne `nbsyll`.

### Notation phonétique et classification

La notation a été confrontée au *Manuel de Lexique 3* (New & Pallier, Tableau 2 et Annexe B) et aux données du projet :

- Le manuel indique explicitement qu'un phonème est représenté par **un seul caractère** (pour éviter les séquences multi-caractères de X-SAMPA). Chaque chaîne `phon` est donc tokenisée en points de code Unicode, après normalisation NFC, et validée contre l'inventaire documenté.
- **Voyelles** : `a i y u o O e E ° 2 9 5 1 @ § 3`
- **Semi-voyelles** : `j 8 w`
- **Consonnes** : `p b t d k g f v s z S Z m n N l R x G`
- Le TSV fourni contient 37 symboles distincts, tous sur un seul point de code. L'inventaire documenté en comporte 38 : le symbole `3` (schwa non élidable) est documenté par le manuel mais absent de ce TSV précis. Aucune ligne du TSV n'a été rejetée pour symbole inconnu.
- Les semi-voyelles forment une classe distincte : elles ne sont pas comptées comme des voyelles ni reclassées comme des consonnes.

### Générer le dictionnaire complet

1. Placer le fichier TSV Lexique 3 dans `data/lexique.tsv` (fichier local, ignoré par Git).
2. Lancer :

```bash
npm run build:dictionary
```

Le script lit les colonnes `ortho`, `phon`, `nbsyll` et `freqlemfilms2`, applique les filtres (`freqlemfilms2 >= 5`, longueur orthographique <= 16, `nbsyll` entre 1 et 5), fusionne les doublons stricts en gardant la fréquence maximale et conserve les variantes de prononciation. Il écrit :

- `data/muserhyme-dictionary.json` : liste compacte et triée des entrées ;
- `data/muserhyme-dictionary.meta.json` : source (`lexique` ou `demo`) et nombre d'entrées.

### Ordre de chargement au runtime

1. `data/muserhyme-dictionary.json` s'il existe et est valide ;
2. sinon `data/muserhyme-demo-words.json` (dictionnaire de démonstration fourni).

Si le TSV est absent mais que `data/muserhyme-dictionary.json` existe déjà, le script ne le modifie pas. Si ni le TSV ni le JSON complet ne sont présents, le script peut générer le JSON à partir du fichier de démonstration (source `demo`).

Le JSON est lu côté serveur avec `fs` ; il ne doit jamais être importé dans un composant client.

## Moteur de rimes

Le moteur est dans `lib/rhyme-engine.ts`. Il est indépendant de React et ne fait aucune phonémisation ni conversion IPA : il travaille uniquement sur les entrées du dictionnaire et les codes Lexique 3.

### Modes

- **`lettres`** : compare les suffixes orthographiques après normalisation NFC + minuscules, accents conservés. Tout suffixe commun non vide compte (longueur minimale 1 caractère). Le mot cible est exclu. Une graphie absente du dictionnaire peut être recherchée dans ce mode à partir de son orthographe.
- **`assonances`** : compare la **dernière voyelle phonémique** du mot, au sens de la classe « voyelles » de Lexique 3. Les consonnes et semi-voyelles ne font pas partie de la clé ; le `°` final est traité comme une voyelle documentée. La comparaison est exacte (`e` et `E` restent distincts, `O` et `o` aussi). Tous les candidats partageant cette voyelle sont retournés ; le tri donne ensuite priorité à ceux dont la fin phonétique depuis cette voyelle est identique à celle du mot cible.
- **`alliterations`** : compare le **premier phonème** du mot, quelle que soit sa classe (consonne, voyelle ou semi-voyelle). Les initiales vocaliques et semi-vocaliques sont donc des clés d’allitération valides.

### Variantes, tri et pagination

- Une graphie peut avoir plusieurs prononciations : le mot cible est représenté par l’ensemble des clés de ses variantes ; un candidat est retenu si au moins une de ses variantes correspond.
- Les résultats sont dédupliqués par graphie. La variante conservée est la mieux classée avant diversification : niveau de correspondance, richesse phonétique, fréquence décroissante, puis ordre déterministe (mot, `phon`, syllabes).
- **Niveau de correspondance** : longueur du suffixe orthographique commun en `lettres` ; en `assonances`, queue phonétique exacte depuis la dernière voyelle prioritaire sur une simple voyelle commune ; en `alliterations`, toutes les correspondances sont au même niveau.
- **Richesse phonétique** : longueur du suffixe phonétique commun avec le mot cible en `lettres` et `assonances`, longueur du préfixe phonétique commun en `alliterations`.
- **Diversification des familles** : dans Lexique 3, la fréquence utilisée (`freqlemfilms2`) est une fréquence de lemme répétée sur ses formes fléchies. À défaut de lemme dans le dictionnaire, le moteur utilise la fréquence exacte comme signature de famille heuristique. Pour chaque groupe « niveau + statut de dérivé + fréquence », l’occurrence `n` (à partir de 0) retire `n` à la richesse (`adjustedRichness = max(0, richesse - n)`) et amortit la fréquence (`effectiveFrequency = fréquence / (n + 1)`). Cela évite qu’une même série de formes conjuguées ou de pluriels occupe les premières pages. Limite : des lemmes distincts ayant la même fréquence arrondie peuvent être regroupés, et cette signature ne reconnaît pas toutes les familles morphologiques.
- **Dérivés directs du mot cible** : un candidat commençant par le mot recherché (au moins 3 caractères, par exemple un pluriel, un féminin ou une forme conjuguée) voit sa richesse phonétique plafonnée à 2 phonèmes. À richesse ajustée égale, il est classé après les candidats non dérivés ; il reste ainsi visible sans dominer les résultats.
- **Tri final** : niveau de correspondance décroissant, richesse ajustée décroissante, non-dérivés avant dérivés directs, fréquence effective décroissante, puis départage déterministe par mot, `phon` et syllabes.
- Le filtre de syllabes compare strictement `nbsyll` (aucun recalcul).
- Pagination : 50 résultats par page par défaut ; une page hors limites est ramenée à la dernière page disponible.

### États renvoyés

`RhymeSearchResult.status` vaut :

- `ok` : recherche effectuée (la liste peut être vide) ;
- `empty_query` : requête vide après normalisation ;
- `phonetics_unavailable` : mot absent du dictionnaire en mode `assonances` ou `alliterations` ;
- `no_key` : mot présent, mais sans clé phonétique exploitable pour le mode demandé (par exemple aucune voyelle phonétique en `assonances`, ou aucun phonème initial en `alliterations`).

## Structure

- `app/` : page, layout, styles, chargement et gestion d'erreur Next.js
- `components/` : formulaire de recherche, résultats, pagination et statistiques
- `lib/` : types, normalisation, phonétique, chargement du dictionnaire, statistiques, présentation et moteur de rimes
- `scripts/` : génération du dictionnaire
- `tests/` : tests unitaires
- `data/` : données de démonstration et fichiers générés
