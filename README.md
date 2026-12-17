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

- Recherche simple, par exemple `amour` en mode `Rimes`.
- Les trois modes : `Rimes`, `Assonances` et `Allitérations`.
- Filtre de syllabes (1 à 5) uniquement en mode `Rimes` ; le filtre est non applicable en `Assonances` et `Allitérations`.
- Pagination : page suivante/précédente, en conservant la requête, le mode et le filtre.
- Mot absent en mode phonétique : message `phonetics_unavailable` pour `Rimes`, `Assonances` et `Allitérations`.
- Source affichée : `Lexique 3` en fonctionnement normal (et non `démo`).

## Interface

L’interface est une page unique rendue côté serveur : formulaire de recherche (client), résultats et statistiques (serveur).

- **Recherche** : un mot, un type de rime (`Rimes`, `Assonances`, `Allitérations`), un genre de rime facultatif (`Tous`, `Féminin`, `Masculin`) disponible dans tous les modes et, uniquement pour `Rimes`, un filtre facultatif de 1 à 5 syllabes ainsi qu’une option « Rimes classiques » (alternance masculin/féminin, prioritaire sur le filtre de genre). Changer une option relance la recherche si un mot est déjà saisi ; les options non applicables au mode courant sont désactivées.
- **Résultats** : 50 résultats par page, triés par proximité phonétique puis fréquence. Chaque ligne affiche le mot, la correspondance, la transcription Lexique 3, le nombre de syllabes totales et la fréquence. Une pagination conserve la requête, le mode et le filtre. À l’affichage, les graphies d’une même page qui partagent exactement le même `phon` sont regroupées sous un représentant (mot le plus court, puis le plus fréquent en cas d’égalité), avec un compteur `×N` et la liste des autres graphies ; le total et la pagination restent ceux du moteur.
- **Statistiques** : nombre de graphies distinctes, de clés de rime distinctes (bloc depuis la dernière voyelle non-schwa jusqu’à la fin), de voyelles distinctes et de consonnes distinctes (les semi-voyelles ne sont comptées ni dans les voyelles ni dans les consonnes).
- **Source** : la page indique `Lexique 3` ou `démo`. En mode démo, un bandeau signale que les résultats sont limités.
- **États** : premier chargement, `phonetics_unavailable` (mot absent du dictionnaire pour un mode phonétique, aucune transcription n’est inventée), `no_key` (pas d’écho exploitable : aucune voyelle non-schwa en `Rimes`, aucune voyelle en `Assonances`, aucune consonne en `Allitérations`), aucun résultat et erreur de chargement.

### Thème sombre par défaut

Le thème sombre est appliqué par défaut avec la classe `dark` sur `<html>` (stratégie A : mode sombre forcé, sans bascule ni détection de la préférence système). Les styles `dark:` de Tailwind sont activés par `@custom-variant dark` dans `app/globals.css`. La classe étant rendue côté serveur, il n'y a pas de flash clair au chargement. Les styles clairs de base sont conservés pour permettre un mode clair ultérieur (retrait de la classe `dark` ou ajout d'un sélecteur).

### Paramètres d'URL

La recherche est partageable et actualisable via l'URL :

- `mot` : mot recherché ;
- `mode` : `rimes` (valeur par défaut), `assonances` ou `alliterations` ;
- `syllabes` : entier de 1 à 5, uniquement pris en compte avec `mode=rimes` ;
- `genre` : `feminin` ou `masculin` (omis pour « Tous »), actif dans tous les modes ;
- `classique` : `1` pour activer les rimes classiques par alternance masculin/féminin (omis si désactivé), uniquement pris en compte avec `mode=rimes` ; prioritaire sur `genre` ;
- `page` : numéro de page à partir de 1 (une page hors limites est ramenée à la dernière page disponible par le moteur).

Exemple : `/?mot=amour&mode=rimes&syllabes=1&page=1`.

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

Le script lit les colonnes `ortho`, `phon`, `nbsyll` et `freqlemfilms2`, applique les filtres (`freqlemfilms2 >= 0.5`, longueur orthographique <= 16, `nbsyll` entre 1 et 5), fusionne les doublons stricts en gardant la fréquence maximale et conserve les variantes de prononciation. Le seuil abaissé à `0.5` inclut des mots français valides mais rares dans le corpus de sous-titres, comme `salarié` (`freqlemfilms2` max `0.52`). Avec les données actuelles, le dictionnaire passe de **38 249 à 75 795 entrées** et de **2 640 832 octets (2,64 Mo décimal / 2,52 MiB)** à **5 227 325 octets (5,23 Mo décimal / 4,99 MiB)** ; 142 694 lignes sont lues, 58 784 filtrées et 8 115 doublons stricts fusionnés. Il écrit :

- `data/muserhyme-dictionary.json` : liste compacte et triée des entrées ;
- `data/muserhyme-dictionary.meta.json` : source (`lexique` ou `demo`) et nombre d'entrées.

### Ordre de chargement au runtime

1. `data/muserhyme-dictionary.json` s'il existe et est valide ;
2. sinon `data/muserhyme-demo-words.json` (dictionnaire de démonstration fourni).

Si le TSV est absent mais que `data/muserhyme-dictionary.json` existe déjà, le script ne le modifie pas. Si ni le TSV ni le JSON complet ne sont présents, le script peut générer le JSON à partir du fichier de démonstration (source `demo`).

Le JSON est lu côté serveur avec `fs` ; il ne doit jamais être importé dans un composant client. Il pèse environ 5,23 Mo (4,99 MiB), au-delà de la limite Vercel de 4,5 Mo pour une réponse HTTP, mais il n’est jamais renvoyé au client : cette limite ne s’applique donc pas à ce fichier sur disque.

## Moteur de rimes

Le moteur est dans `lib/rhyme-engine.ts`. Il est indépendant de React et ne fait aucune phonémisation ni conversion IPA : il travaille uniquement sur les entrées du dictionnaire et les codes Lexique 3.

### Conventions

- **Convention B (approximation documentée, `Rimes`)** : le noyau tonique est la dernière voyelle non-schwa de `phon`. L’accent réel n’est pas détecté ; les verbes en `-er` et quelques mots savants sont des limites connues, non traitées par une règle d’accent inventée.
- **Schwa `°`** : en `Rimes`, le `°` final est traité comme une voyelle de rime féminine et compte dans le bloc rimant ; un mot dont la seule voyelle est `°` a pour clé `°`. En `Assonances`, toutes les voyelles du `phon` participent à la séquence, `°` compris.
- **Nasales** : `@`, `5`, `§`, `1` sont des voyelles atomiques dans la notation du projet ; aucune décomposition en voyelle + nasale n’est effectuée.
- **Semi-voyelles** : `j`, `8`, `w` ne sont ni voyelles ni consonnes. Elles ne comptent pas comme syllabe de rime et ne participent ni aux séquences de voyelles ni à celles de consonnes.

### Modes

- **`Rimes`** : « Sons finaux identiques, de la dernière voyelle accentuée à la fin du mot ». Clé = bloc rimant, de la dernière voyelle non-schwa jusqu’à la fin du mot, coda comprise. Exemples : `amour` → `uR`, `soleil` → `Ej`, `blanche` → `@S°`, `table` → `abl`.
- **`Assonances`** : « Au moins une voyelle du mot cible, dans le même ordre ». Écho vocalique riche : un candidat est retenu s’il partage au moins `N = 1` voyelle avec la séquence complète des voyelles du mot cible, dans le même ordre (sous-séquence, pas nécessairement contiguë). Exemple : `amour` (`a`, `u`) et `jour` (`u`) partagent `u` ; `amours` partage `a`, `u`. `matched` contient une plus longue sous-séquence commune.
- **`Allitérations`** : « Au moins une consonne du mot cible, dans le même ordre ». Écho consonantique riche : un candidat est retenu s’il partage au moins `N = 1` consonne avec la séquence complète des consonnes du mot cible, dans le même ordre (sous-séquence). Toutes les consonnes du mot comptent, pas seulement l’initiale : `bonjour` (`b`, `Z`, `R`) et `jour` (`Z`, `R`) partagent `ZR`. Une initiale vocalique n’est pas disqualifiante si le mot contient une consonne ; `no_key` seulement si la séquence de consonnes est vide.
- **Seuil `N`** : fixé à `1` dans ce MVP, non réglable par l’utilisateur.

### Filtre de syllabes

Actif uniquement en `Rimes`. Il compare `rhymeSyllables`, c’est-à-dire le nombre de voyelles du bloc rimant seulement (y compris `°` final), jamais le nombre total `syllables` du mot. Exemple : `toujours` (`tuZuR`, 2 syllabes totales, 1 syllabe de rime) passe le filtre `syllabes=1` pour `amour`. Le filtre est désactivé en `Assonances` et `Allitérations`.

### Genre et rimes classiques

- **Genre** (`getRhymeGender`) : une rime est féminine lorsque le dernier phonème de `phon` est le schwa `°`, masculine sinon ; un `phon` vide renvoie `null`. C’est une approximation de la graphie (e muet final `e`, `es`, `ent` silencieux) : Lexique 3 est incohérent sur la présence du `°` (cf. `table` vs `probable`). Le filtre `gender` s’applique aux candidats dans les trois modes ; le mot cible n’est pas filtré (il est déjà exclu des résultats).
- **Rimes classiques** (`classical`) : actif uniquement en `Rimes`. En mode classique, la clé de rime ignore le `°` final pour permettre l’alternance masculin/féminin, puis seuls les candidats de genre opposé à celui du mot cible sont retenus. Exemple : `blanche` (`bl@S°`, féminin) compare la clé `@S` et retient des candidats masculins comme `dimanche` (`dim@S`) ou `blanches` (`bl@S`). `amour` (`amuR`, masculin) cherche des candidats féminins en `uR°` ; aucun mot féminin de cette terminaison n’existe dans Lexique 3, donc cette recherche donne 0 résultat, ce qui est le comportement attendu. Si `gender` et `classical` sont tous deux actifs, `classical` prime et le filtre de genre est ignoré. Si le mot cible n’a pas de genre (`phon` vide), `classical` est ignoré. Les règles classiques complémentaires (rime normande, liaison supposée, consonne d’appui) ne sont pas couvertes.

### Variantes, tri et pagination

- Une graphie peut avoir plusieurs prononciations : toutes les variantes du mot cible sont utilisées ; un candidat est retenu si au moins une variante correspond. Une seule ligne par graphie est retournée, la variante la mieux classée étant conservée.
- Ordre de tri :
  - en `Rimes` : identité phonétique exacte avec une variante cible (homophones), puis richesse (longueur du préfixe commun des blocs rimants plus consonne(s) d’appui immédiatement avant la voyelle tonique), puis fréquence décroissante ;
  - en `Assonances` : nombre maximal de voyelles communes dans le même ordre (longueur de la plus longue sous-séquence commune), puis fréquence décroissante ;
  - en `Allitérations` : nombre maximal de consonnes communes dans le même ordre (longueur de la plus longue sous-séquence commune), puis fréquence décroissante ;
  - dans tous les modes, ordre déterministe final (`word`, `phon`, `syllabes`).
- En `Assonances` et `Allitérations`, il n’y a pas de critère distinct d’identité exacte : un homophone complet obtient naturellement le nombre maximal de phonèmes communs.
- Sont supprimés : plafond des dérivés directs, statut dérivé, diversification par famille de fréquence, `adjustedRichness` et `effectiveFrequency`. La fréquence ne passe jamais devant la proximité phonétique.
- Le mode `Lettres` est supprimé : le dictionnaire de rimes est phonétique.
- Pagination : 50 résultats par page par défaut ; une page hors limites est ramenée à la dernière page disponible.
- Regroupement d’affichage : sur une même page, les graphies partageant exactement le même `phon` sont affichées sous un représentant (mot le plus court, puis le plus fréquent) avec `×N` et la liste des autres graphies. Le total et la pagination restent ceux du moteur.

### États renvoyés

`RhymeSearchResult.status` vaut :

- `ok` : recherche effectuée (la liste peut être vide) ;
- `empty_query` : requête vide après normalisation ;
- `phonetics_unavailable` : mot absent du dictionnaire en mode `rimes`, `assonances` ou `alliterations` ;
- `no_key` : mot présent, mais sans écho exploitable pour le mode demandé (aucune voyelle non-schwa en `Rimes`, aucune voyelle en `Assonances`, aucune consonne en `Allitérations`).

### Limites

- `table` (`tabl`) et `probable` (`pRobabl°`) ne riment pas ensemble en `Rimes` par défaut dans les données actuelles, car Lexique 3 marque le `°` de façon incohérente pour le e muet ; en mode classique, la comparaison sans `°` final les rapproche.
- Avec `N = 1`, `Assonances` et `Allitérations` sont très larges (plusieurs milliers de résultats) et les formes fléchies de même fréquence peuvent occuper les premiers rangs ; le regroupement d’affichage en atténue l’impression.
- Les variantes régionales et les règles classiques complémentaires (rime normande, liaison supposée, consonne d’appui) ne sont pas couvertes dans ce MVP.
- Le genre des rimes repose uniquement sur le `°` final de Lexique 3 (approximation, cf. `table` et `probable`) ; les rimes classiques comparent la clé sans `°` final et imposent le genre opposé. `blanc` (`bl@`) ne partage pas la clé `@S` de `blanche` (`bl@S°`) et n’apparaît donc pas dans cette recherche.
- Aucun enrichissement du schéma JSON n’est nécessaire : les clés, séquences et le compte de syllabes de rime sont dérivés de `phon` au runtime.

## Structure

- `app/` : page, layout, styles, chargement et gestion d'erreur Next.js
- `components/` : formulaire de recherche, résultats, pagination et statistiques
- `lib/` : types, normalisation, phonétique, chargement du dictionnaire, statistiques, présentation et moteur de rimes
- `scripts/` : génération du dictionnaire
- `tests/` : tests unitaires
- `data/` : données de démonstration et fichiers générés
