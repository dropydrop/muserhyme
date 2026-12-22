# MuseRhyme

Dictionnaire de rimes français construit avec Next.js (App Router), TypeScript et Tailwind CSS.

L’application comprend le dictionnaire (`/`), l’analyseur de textes (`/analyseur`), le mode freestyle (`/freestyle`) et le mode jeu Blitz (`/blitz`), en s’appuyant sur les fondations, les données et le moteur de rimes (`lib/rhyme-engine.ts`).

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
- Onglet `Analyseur` : coller un texte, cliquer sur `Analyser`, vérifier le surlignage des rimes, les syllabes par ligne et le total, puis ouvrir le menu d’un mot et remplacer un mot par une suggestion.
- Onglet `Freestyle` : vérifier le mot courant, sa phonétique et sa clé, le mot suivant, l’historique (avec le mot préchargé grisé tant qu’il n’est pas utilisé), le compteur `N mots uniques tirés`, la barre de progression, le chronomètre `mm:ss`, le bouton `Suivant` (et la barre espace), puis attendre dix secondes pour voir Mot 1 → Mot 2 → nouvelle paire, en vérifiant que chaque Mot 2 rime toujours avec son Mot 1 (même clé de rime).
- Onglet `Blitz` : vérifier le compte à rebours de 25 secondes, une réponse valide (score = richesse réelle, +4 s, feedback vert), une réponse invalide (-1 s, feedback rouge), une réponse déjà acceptée dans la session (feedback rouge sans pénalité), le passage de niveau à 5, 15 et 30 mots trouvés et le bouton `Rejouer` en fin de partie.

## Interface

L’interface comprend quatre pages rendues côté serveur, reliées par une navigation partagée en haut : **Dictionnaire** (`/`), **Analyseur** (`/analyseur`), **Freestyle** (`/freestyle`) et **Blitz** (`/blitz`). La page dictionnaire reste un formulaire de recherche (client), des résultats et des statistiques (serveur).

- **Recherche** : un mot, un type de rime (`Rimes` — « Mêmes sons finaux », `Assonances` — « Mêmes voyelles », `Allitérations` — « Mêmes consonnes ») et, uniquement pour `Rimes`, un filtre facultatif de 1 à 5 syllabes. Les définitions techniques complètes des modes sont disponibles dans l’infobulle de chaque mode et dans l’encart permanent de l’interface. Changer une option relance la recherche si un mot est déjà saisi ; les options non applicables au mode courant sont désactivées.
- **Résultats** : 50 résultats par page, triés par score composite en `Rimes` (homophones exacts d’abord) et par proximité phonétique puis fréquence en `Assonances` et `Allitérations`. L’en-tête affiche uniquement le mot saisi avec chaque phonème sous forme de bouton cliquable (multi-sélection, sans bouton d’effacement) et, à droite, le nombre de résultats. Dès qu’au moins un phonème est sélectionné, la page courante est réordonnée sans filtrage ni changement du total ou de la pagination : d’abord les candidats contenant tous les phonèmes sélectionnés, puis ceux qui les placent à la même position depuis la fin (dernier phonème = position 1), puis le plus de phonèmes à la bonne position, puis le plus de phonèmes sélectionnés présents, puis l’ordre normal du moteur. La sélection est locale à la session et se réinitialise quand le mot cible change. Chaque ligne affiche le mot, puis sa transcription Lexique 3 avec les phonèmes correspondants en gras, suivie du nombre de syllabes totales ; la fréquence n’est jamais affichée. Une pagination conserve la requête, le mode et le filtre. Les homophones de lemmes différents restent sur des lignes distinctes ; les formes fléchies partageant exactement le même `phon` et le même `lemme` normalisé sont regroupées sous une ligne représentative avec un compteur `×N` (titre et `aria-label` listant les formes). Le regroupement n’a lieu que si le `lemme` est présent ; le total et la pagination restent ceux du moteur (graphies distinctes).
- **Statistiques** : nombre de graphies distinctes, de clés de rime distinctes (bloc depuis la dernière voyelle non-schwa jusqu’à la fin), de voyelles distinctes et de consonnes distinctes (les semi-voyelles ne sont comptées ni dans les voyelles ni dans les consonnes).
- **Source** : la page indique `Lexique 3` ou `démo`. En mode démo, un bandeau signale que les résultats sont limités.
- **États** : premier chargement, `phonetics_unavailable` (mot absent du dictionnaire pour un mode phonétique, aucune transcription n’est inventée), `no_key` (pas d’écho exploitable : aucune voyelle non-schwa en `Rimes`, aucune voyelle en `Assonances`, aucune consonne en `Allitérations`), aucun résultat et erreur de chargement.

## Analyseur de texte

La page `/analyseur` contient une zone de texte, un bouton `Analyser` et le résultat en dessous ; la zone de texte reste au-dessus pour relancer une analyse. La logique est dans `lib/analyzer.ts` (sans accès fichier), les routes serveur dans `app/api/analyze/route.ts` et `app/api/suggest/route.ts`.

- **Découpage** : les mots sont repérés avec `[a-zA-Zàâäéèêëïîôöùûüÿçœæ'’‘-]+`. Les apostrophes droites et courbes (`'`, `’`, `‘`) sont acceptées et normalisées vers `'` pour la recherche et l’élision. Les élisions courantes sont ignorées (`l'amour` → `amour` analysé). Un mot composé connu reste entier (`peut-être`) ; sinon il est découpé sur le trait d’union ou l’apostrophe (`peut` + `être`). Le texte affiché n’est jamais modifié par la normalisation.
- **Normalisation dictionnaire** : la recherche se fait d’abord sur la forme NFC en minuscules, puis avec les ligatures repliées (`œ` → `oe`, `æ` → `ae`) sans changer le texte affiché. Si aucune forme exacte n’existe, un repli sans accents est tenté (`traine` → `traîne`, `ete` → `été`) uniquement lorsqu’il donne une entrée unique ou plusieurs entrées ayant toutes la même clé de rime non nulle ; en cas de clés divergentes, seules les entrées dont la graphie se termine par le même caractère que la requête sont retenues si elles partagent une clé non nulle (`traine` → `traîne`, sans confondre `traîné`). Une collision ambiguë (`côté` vers `cote`/`côte`) reste inconnue. Les exemples `cœur`/`coeur`, `œil`/`oeil`, `ete`/`été` et `traine`/`traîne` sont ainsi reconnus.
- **Rimes locales (non transitives)** : les mots de même clé de rime (`getRhymeKey`) sont regroupés en clusters locaux dont l’étendue `max ligne - min ligne` est au plus 4, sur les lignes logiques non vides (`|Δ ligne| ≤ 4`, fenêtre inclusive de 5 lignes). Un mot sans voisin à 4 lignes dans son cluster n’est pas surligné ; un texte sur une seule ligne mesure la distance en nombre de mots. Chaque cluster local reçoit sa propre couleur (`RHYME_COLOR_COUNT = 10`, recyclage au-delà) ; deux occurrences lointaines de la même clé forment deux groupes distincts. Les clés pauvres d’un seul phonème sans coda (`°`, `e`, `E`, `a`, `i`, `o`, `u`, `y`, `2`, `@`, `§`, `5`, `1`, y compris les voyelles nasales seules) sont masquées par défaut dans l’API (`includeWeakRhymes` absent) mais la case « Afficher les rimes pauvres » de l’analyseur est activée par défaut : elles sont donc surlignées dès la première analyse, et la case permet toujours de les masquer puis de les réafficher. Aucune richesse de rime n’est calculée.
- **Limite Lexique 3 (`des`)** : dans le dictionnaire, `des` a pour transcription `de` (voyelle fermée), donc pour clé `e`. Il est ainsi groupé avec `été` (`ete`, clé `e`) et `respirer` (`REspiRe`, clé `e`) lorsque les rimes pauvres sont affichées, et non avec les clés en `E` ouvert. En français courant, `des` est souvent prononcé /dɛ/ ; Lexique 3 fournit ici la variante fermée et aucune prononciation n’est inventée. Les clés `e` et `E` restent distinctes dans le moteur (`de` → `e`, `dE` → `E`).
- **Surlignage** : seule la partie rimante orthographique est marquée, à partir du groupe vocalique de la voyelle tonique (en ignorant un `e` final muet simple) et jusqu’à la fin du mot : `ordinateur` → `eur`, `blanche` → `anche`, `amour` → `our`. Les groupes utilisent dix couleurs cycliques distinctes et lisibles en thème sombre ; au-delà de dix clusters, les couleurs sont recyclées dans le même ordre.
- **Mots inconnus et estimations** : un mot absent du dictionnaire est signalé par `?` ; sa transcription, sa clé et ses syllabes restent inconnues (`+ ?`). Dans son menu, le champ « Mot de référence (homonyme ou mot connu) » propose l’autocomplétion des mots connus ; un mot saisi qui existe remplace le token et relance l’analyse. Un mot inconnu n’est jamais remplacé automatiquement : un bouton explicite « Estimer la prononciation » applique une G2P heuristique simple (graphèmes `ou`, `oi`, `au/eau`, `eu/œu`, `an/en/on/in/un`, `ch`, `gn`, `ill`, `-er/-é/-ez`) ; les consonnes finales muettes ne sont retirées que par des règles ciblées (`s` final, puis `t`/`d`/`x`/`z`/`p`/`g`) avec des exceptions et formes courantes (`net`, `sept`, `est`, `index`, `campus`, `gaz`, `bus`, `cap`, `gag`, `pied`, `pays`, `stop`, `loup`, `temps`), et la G2P reste volontairement approximative (pas de lexique de prononciation). Elle remplace le mot, le marque `~` avec un `title` explicatif et `phonSource: "estimated"`. L’estimation est annulable (`Annuler l’estimation`) et n’est jamais comptée comme une syllabe fiable.
- **Assonances et allitérations** : la case « Assonances et allitérations » (`showSoundDevices`, désactivée par défaut) calcule, sur les mots du dictionnaire ou estimés explicitement (les `?` restent exclus), les paires situées sur la même ligne ou à au plus 2 lignes (`SOUND_DEVICE_LINE_WINDOW = 2`). Les mots-outils ne sont plus exclus : une paire mot-outil + mot lexical est autorisée avec un score réduit, une paire de deux mots-outils n’est retenue que si elle partage au moins 2 voyelles, et en allitération un mot-outil ne peut matcher que par sa consonne d’attaque. Une paire peut cumuler rime et dispositif : les mêmes clés de rime ou le même groupe local ne sont plus exclus, et les voyelles internes hors suffixe rimant restent éligibles (`ouvrir`/`mourir` → `u`). Seuls les phonèmes communs situés entièrement dans les suffixes rimants sont pénalisés. Une assonance demande au moins une voyelle commune hors schwa `°` dans le même ordre ; une allitération compare les consonnes au même rang, de l’attaque vers les consonnes plus lointaines avec un score décroissant. Après génération de tous les candidats scorés (phonèmes communs, son interne, proximité, mots lexicaux > mots-outils, pénalités de rime), la sélection procède par couverture : passe 1 sur les paires donnant un premier marqueur à deux mots encore non couverts, passe 2 pour compléter avec les meilleures paires restantes. Plafonds : 2 assonances et 2 allitérations maximum par mot, et 4 assonances / 6 allitérations par ligne réellement couverte. Chaque groupe expose les phonèmes communs et des marqueurs localisés (`highlights`) sur les lettres précises du mot qui portent ces phonèmes (par exemple le `r` de `mirage`/`pirate`, les `i` et `a` de `mirage`/`pirate`, le `b` de `bateau`/`ballon`), avec repli sur le mot entier si l’alignement est impossible. Les marqueurs se cumulent entre eux et avec le fond coloré d’une rime : assonance en pointillés turquoise (trait 2 px, décalage 3 px), allitération en barre rose (trait plein 3 px, décalage 7 px, toujours sous les pointillés), avec légende explicite et `title` détaillés. Le menu d’un mot regroupe, lorsque la case est active, les partenaires par type et phonèmes communs (par exemple `Assonance u — avec « ouvrir », « mourir »`), ou indique leur absence.
- **Syllabes** : le nombre de syllabes est additionné par ligne et au total à partir de `nbsyll` du dictionnaire ; chaque ligne affiche `+ ?` si elle contient au moins un mot inconnu ou estimé sans syllabes fiables.
- **Défilement automatique** : après un clic sur `Analyser` et une fois le résultat rendu, la page défile en douceur jusqu’en haut de la section résultat (`scrollIntoView`, `block: "start"`) pour laisser de la place sous le texte au menu d’un mot. Le défilement ne se produit pas si l’analyse échoue ou si aucun mot n’est détecté, et uniquement après l’action `Analyser` (pas après un remplacement de mot, un changement d’option ni à chaque re-render). Si `prefers-reduced-motion: reduce` est actif, le défilement est instantané (`behavior: "auto"`).
- **Menu d’un mot** : un clic ouvre un menu avec la transcription phonétique, la clé de rime, 12 suggestions de rimes triées par pertinence (le moteur `Rimes`) pour un mot connu, et le champ de référence avec autocomplétion (au plus 10 mots, classés par pertinence de rime puis fréquence). Cliquer sur une suggestion ou une complétion remplace le mot et relance l’analyse ; pour un mot inconnu, seule une action explicite d’estimation ou un choix de mot connu remplace le token. Un mot estimé affiche `~`, `phonSource: "estimated"` et permet d’annuler l’estimation pour restaurer le texte d’origine.
- **API** : `POST /api/analyze` reçoit `{ "text": "..." }` (20 000 caractères maximum) et accepte aussi `includeWeakRhymes`, `showSoundDevices` (ou `includeAssonances`/`includeAlliterations`) et `estimatedWords` (200 mots maximum, 64 caractères chacun) ; la réponse contient `words`, `lines`, `groups`, `soundDevices`, `assonances`, `alliterations` et les totaux. Les dispositifs sonores sont plafonnés à 2 000 mots éligibles (`MAX_SOUND_DEVICE_WORDS`). `POST /api/suggest` reçoit `{ "target": "amour", "prefix": "j" }` (`target` et `prefix` limités à 64 caractères, `prefix` facultatif) et renvoie `suggestions` (12 max), `completions` (10 max) et `prefixKnown` pour savoir si le préfixe est exactement un mot connu. Le dictionnaire est chargé uniquement côté serveur et n’est jamais envoyé au client.

### Thème sombre par défaut

Le thème sombre est appliqué par défaut avec la classe `dark` sur `<html>` (stratégie A : mode sombre forcé, sans bascule ni détection de la préférence système). Les styles `dark:` de Tailwind sont activés par `@custom-variant dark` dans `app/globals.css`. La classe étant rendue côté serveur, il n'y a pas de flash clair au chargement. Les styles clairs de base sont conservés pour permettre un mode clair ultérieur (retrait de la classe `dark` ou ajout d'un sélecteur).

### Paramètres d'URL

La recherche est partageable et actualisable via l'URL :

- `mot` : mot recherché ;
- `mode` : `rimes` (valeur par défaut), `assonances` ou `alliterations` ;
- `syllabes` : entier de 1 à 5, uniquement pris en compte avec `mode=rimes` ;
- `page` : numéro de page à partir de 1 (une page hors limites est ramenée à la dernière page disponible par le moteur).

Exemple : `/?mot=amour&mode=rimes&syllabes=1&page=1`.

## Freestyle

La page `/freestyle` affiche un mot courant en grand avec sa transcription phonétique et sa clé de rime, son mot suivant (avec les mêmes informations), une barre de progression du changement automatique, un chronomètre global `mm:ss`, un bouton `Suivant` (raccourci barre espace), les 10 derniers mots tirés et un compteur `N mots uniques tirés`. Le chronomètre démarre au premier mot et ne repart pas à zéro lors des changements ou des skips ; il repart à zéro au rechargement de la page.

- **Tirage par paires** : Mot 1 est tiré aléatoirement parmi les candidats éligibles dont la famille de rimes contient au moins une autre réponse dans le pool filtré ; les candidats sans aucune réponse (par exemple `peur`, dont la clé `2R` ne conserve aucun homophone dans le pool filtré) ne sont jamais tirés. Les mots déjà utilisés (`usedWords`) sont évités en priorité ; si tous les candidats éligibles ont déjà été utilisés, le pool éligible complet est réutilisé. Mot 2 est toujours tiré dans la même famille de rimes (même clé) que Mot 1, hors Mot 1 et en privilégiant les mots non utilisés ; si la famille n’a plus de candidat non utilisé, un autre mot de la même famille est réutilisé. Aucun fallback « Mot 2 indépendant » n’existe : `rhymes` vaut toujours `true` pour un Mot 2 et `fallback` vaut toujours `false`. Si aucun Mot 1 éligible ou aucune réponse rimante n’est disponible, l’API renvoie `409` avec `code: "freestyle_pool_empty"` et un message indiquant que le pool Freestyle est épuisé. La paire suivante repart d’un nouveau Mot 1 : aucune chaîne entre les paires.
- **Filtres serveur** : `frequency >= 10` (`FREESTYLE_MIN_FREQUENCY`, `freqlemfilms2`), exclusion des formes verbales conjuguées via `cgram`/`lemme` (repli sur l’heuristique de terminaisons et la liste blanche si l’un des deux champs manque), déduplication des homophones exacts par `phon` (priorité `NOM`, puis fréquence maximale, puis ordre alphabétique), puis forme : `syllables` de 1 à 4 (`nbsyll`), longueur orthographique <= 12, mots-outils exclus (liste de l’analyseur complétée des formes élidées et mots-outils courants), transcription du dictionnaire uniquement (aucune estimation G2P) et clé de rime non vide. Le pool est construit une seule fois au chargement du module `lib/freestyle-pool.ts` et partagé par les requêtes ; le dictionnaire global, l’analyseur et le moteur de rimes ne sont pas modifiés. Avec le dictionnaire complet : 30 395 entrées à fréquence ≥ 10, 7 381 après exclusion des verbes, 3 833 après déduplication des homophones et 3 691 candidats finaux. Parmi eux, 3 589 candidats (172 clés de rime) possèdent au moins une autre réponse rimante dans le pool et sont éligibles comme Mot 1 ; les 102 candidats isolés (102 clés, dont `peur`) ne sont jamais tirés comme Mot 1. La moyenne est d’environ 252,8 réponses disponibles par Mot 1 éligible (médiane 84). La clé `iS` contient désormais `riche` et `fiche` (entrée `NOM`) : `riche` n’est plus isolé.
- **Changement automatique** : toutes les 10 secondes (`FREESTYLE_INTERVAL_MS = 10_000`), le mot courant devient Mot 2 dans la même paire, puis le Mot 1 suivant d’une nouvelle paire, etc. Le mot suivant est préchargé afin d’être affiché avec sa phonétique et sa clé ; la barre se remplit sur 10 secondes.
- **Skip** : le bouton `Suivant` ou la barre espace abandonne la paire courante, marque le mot courant et le cas échéant le mot préchargé non utilisé comme passés dans l’historique, puis tire une nouvelle paire complète (nouveau Mot 1 puis son Mot 2). Le timer de changement repart à zéro. Un seul comportement pour tous les skips.
- **Historique** : les 10 derniers mots tirés, dans l’ordre chronologique. Le mot suivant préchargé y entre dès qu’il est affiché, avec un style discret (pointillés, grisé, italique) tant qu’il n’est pas utilisé ; les mots skippés sont barrés et atténués. Aucune statistique ni score.
- **Mots déjà tirés** : côté client, un état React (`Set` de chaînes, doublé d’une `ref` pour éviter les lectures obsolètes) mémorise chaque mot reçu de l’API, qu’il soit affiché ou préchargé, et l’envoie dans `usedWords` à chaque tirage. Le suivi est propre à la session et repart vide au rechargement de la page ; le compteur affiche sa taille. Côté serveur, les mots utilisés sont exclus des tirages comme décrit ci-dessus.
- **API** : `POST /api/freestyle/next` reçoit `{ "context": "first" }` pour un Mot 1 ou `{ "context": "second", "firstWord": "amour" }` pour un Mot 2 (`firstWord` limité à 64 caractères), avec `usedWords` facultatif (tableau d’au plus 10 000 chaînes non vides de 1 à 64 caractères après `trim`). La réponse JSON contient `context`, `word` (`word`, `phon`, `rhymeKey`), `rhymesWith`, `rhymes` et `fallback`. Le dictionnaire est lu uniquement côté serveur et n’est jamais envoyé au client. Les erreurs de corps, de contexte, de `usedWords` ou de `firstWord` inconnu renvoient `400` ; l’absence de Mot 1 éligible ou de réponse rimante pour le Mot 1 demandé (par exemple `firstWord: "peur"`) renvoie `409` avec `code: "freestyle_pool_empty"` ; une erreur serveur renvoie `500`.

## Blitz

La page `/blitz` est un jeu de rapidité : une cible est tirée aléatoirement, le joueur doit proposer un mot qui rime avec elle à la richesse exigée par le niveau courant, avant la fin du compte à rebours. La partie commence avec 25 secondes (`BLITZ_INITIAL_TIME_MS = 25_000`) et le chronomètre repose sur une échéance réelle (`performance.now()`) mise à jour par `requestAnimationFrame`.

- **Niveaux et seuils** : le niveau dépend du nombre de mots trouvés (`found`) : niveau 1 (0 à 4 mots trouvés) exige une richesse ≥ 1 ; niveau 2 (5 à 14) ≥ 2 ; niveau 3 (15 à 29) ≥ 3 ; niveau 4 (30 et plus) ≥ 4. Aucun seuil supérieur à 4 n’est exigé. Le score total additionne la richesse réelle de chaque réponse acceptée, pas le seuil minimal.
- **Richesse** : identique au critère du moteur (`lib/rhyme-engine.ts`), sans le modifier : `getBlitzRhymeRichness` exige d’abord la même clé de rime (`getRhymeKey`), puis additionne la longueur du préfixe commun des blocs rimants (de la dernière voyelle non-schwa jusqu’à la fin) et la longueur du préfixe commun des consonnes d’appui immédiatement avant la voyelle tonique. Une clé `°` seule (schwa final sans autre voyelle) a une richesse de 1. Une réponse de clé différente ou absente a une richesse de 0.
- **Validation** : `POST /api/blitz/validate` accepte tout mot distinct du dictionnaire, pas seulement les candidats filtrés, avec le repli contrôlé d’accents/ligatures de la recherche (`cœur`/`coeur`, `traine` → `traîne`) et la sélection de la meilleure entrée en cas d’homographe (fréquence, puis mot, puis phon). La réponse renvoie `exists`, `sameRhyme` et `richness` ; le client refuse aussi une réponse dont la clé repliée est celle de la cible, une réponse inconnue, une clé différente ou une richesse inférieure au niveau courant. L’index Blitz du dictionnaire complet (lecture et validation) est préparé une seule fois au chargement du module et partagé avec le tirage.
- **Compte à rebours et score** : réponse acceptée : `+4 000 ms`, `found + 1`, `score + richesse réelle` ; réponse refusée (mot inconnu, mauvaise rime, richesse insuffisante, cible elle-même) : `-1 000 ms`, `missed + 1`, score inchangé. Le temps ne descend jamais sous zéro et un bonus n’est pas accordé après expiration. À 0, la partie se termine et affiche score total, mots trouvés, mots ratés et le bouton `Rejouer` (qui relance une partie au niveau 1 et redonne le focus au champ).
- **Réponses répétées et état `validating`** : la liste des réponses acceptées est un ensemble (`Set`) conservé sur toute la session, pas seulement sur la cible courante. Une réponse déjà acceptée est refusée avec le feedback rouge, sans pénalité de temps ni incrément de `missed` ; une réponse refusée n’est jamais mémorisée. L’ensemble n’est vidé que par `Rejouer` ou un rechargement. Pendant l’appel de validation, `validating` bloque toute nouvelle soumission (le bouton est désactivé et le champ garde le focus) ; les requêtes obsolètes sont ignorées par identifiant de partie et de requête.
- **Filtres des cibles** : `frequency >= 10` (`BLITZ_MIN_FREQUENCY`, `freqlemfilms2`) → exclusion des formes verbales conjuguées via `cgram`/`lemme` (repli sur l’heuristique de terminaisons et la liste blanche si `cgram` ou `lemme` manque) → déduplication des homophones exacts → filtrage de forme (`syllables` de 1 à 4, longueur orthographique <= 12, mots-outils exclus, transcription du dictionnaire uniquement, clé de rime non vide, une seule cible par graphie normalisée). Dans le TSV Lexique 3, les codes réels sont `VER`, `NOM`, `ADJ`, `ADV`, `AUX`, etc. ; `VER` et `AUX` sont reconnus comme verbaux (ainsi que l’alias `VERB`). Une entrée verbale est exclue si son lemme normalisé diffère du mot : `pleureront` (`pleurer`), `réjouira` (`réjouir`), `rouvrirez` (`rouvrir`), `proclame` (`proclamer`) et `aurai` (`avoir`) sont exclus, tandis que l’infinitif `manger` reste éligible. Les catégories non verbales (`NOM`, `ADJ`, `ADV`, etc.) sont conservées à ce stade. En repli, les terminaisons conjuguées (`-e`, `-es`, `-ent`, `-ais`, `-ait`, `-aient`, `-ai`, `-rai`, `-ras`, `-ra`, `-rons`, `-rez`, `-ront`, `-is`, `-it`, etc.) sont filtrées sauf mots de la liste blanche (`normale`, `casque`, `chat`, `amour`, `table`, `chaise`, `enfant`, `temps`, `vrai`, `essai`, etc.). Le dictionnaire complet reste disponible pour la validation des réponses.
- **Homophones et disponibilité réelle** : après exclusion des verbes, les entrées partageant exactement le même `phon` sont regroupées ; reste prioritairement celle de catégorie `NOM`, puis de fréquence maximale et enfin d’ordre alphabétique. Le générateur du dictionnaire conserve désormais les entrées de `cgram` différents : un `NOM` et un `VER` de même graphie restent deux entrées, puis le filtre des verbes écarte le `VER` conjugué et la priorité `NOM` s’applique. Une cible n’est proposée que si au moins deux réponses valides distinctes atteignent la richesse exigée pour le niveau demandé. Une réponse valide est une graphie normalisée distincte de la cible, avec la même clé de rime et une richesse suffisante ; deux graphies homophones distinctes comptent comme deux réponses, contrairement aux variantes d’une même graphie. Les mots déjà utilisés comme cibles (`usedTargetWords`) sont retirés du décompte des réponses disponibles : une cible qui n’en conserve plus qu’une seule est écartée. Un homophone ou une forme verbale écarté comme cible peut donc rester une réponse valide.
- **Pool et statistiques réelles** : avec le dictionnaire complet (83 854 entrées), le seuil 10 conserve 30 395 entrées, puis 7 381 après exclusion des verbes, 3 833 après déduplication des homophones et 3 691 après filtrage de forme. Avec le minimum de deux réponses valides par cible et par niveau, les cibles disponibles pour les niveaux 1 à 4 sont respectivement 3 661, 3 271, 1 735 et 449 (251, 251, 241 et 151 familles de rime). Le pool de niveau 4 reste pourvu sans repli particulier, avec notamment `brac` (`bRak`) qui compte deux réponses homophones distinctes de richesse 4 (`braque` et `brak` dans les tests) ; l’exemple réel `forme` reste éligible aux quatre niveaux. L’index et le pool sont mémoïsés par promesse de module ; un tirage vide renvoie explicitement `409` avec `code: "blitz_pool_empty"`.
- **Exclusions de session et repli** : le client mémorise les mots cibles déjà tirés (`usedTargetWords`) et les clés de rime des cibles déjà tirées (`usedRhymeKeys`). Un tirage exclut strictement les mots cibles utilisés et les familles de rime utilisées, sans repli qui ignorerait une famille interdite, et retire aussi les mots déjà utilisés du décompte des réponses disponibles. Si aucun candidat ne satisfait les exclusions et le minimum de deux réponses valides, l’API répond `409` et l’interface affiche « Pool épuisé. » sans réinitialiser les ensembles. Les ensembles ne sont vidés que par `Rejouer` ou un rechargement.
- **Exemples vérifiés** : niveau 1 — `table` (`tabl`, clé `abl`) → `sable` (`sabl`, richesse 3) et `cartable` (`kaRtabl`, richesse 4) ; `maison` (`mEz§`, clé `§`) → `saison` (`sEz§`, richesse 2) et `abusons` (`abyz§`, richesse 2) ; `chaise` (`SEz`, clé `Ez`) → `braise` (`bREz`, richesse 2) et `chaises` (`SEz`, richesse 3). Niveau 4 — `forme` (`fORm`, clé `ORm`) → `chloroforme` (`kloRofORm`, richesse 4) et `conforme` (`k§fORm`, richesse 4) ; `transfert` (`tR@sfER`, clé `ER`) → `atmosphère` (`atmosfER`, richesse 4) et `sphère` (`sfER`, richesse 4) ; `discret` (`diskRE`, clé `E`) → `discrets` (`diskRE`, richesse 4) et `indiscret` (`5diskRE`, richesse 4). Ces cibles appartiennent bien aux pools disponibles de leur niveau et chacune possède au moins deux réponses valides atteignant la richesse demandée.
- **Interface** : compte à rebours en secondes, score total, mots trouvés, mots ratés, cible affichée dans une zone `aria-live`, champ de saisie et bouton `Valider` (visible aussi sur mobile). `Entrée` et `Espace` valident hors composition IME (`isComposing`) ; le champ est refocalisé à chaque nouvelle cible. Le feedback vert/rouge dure `300 ms` (`BLITZ_FEEDBACK_DURATION_MS`), avec une annonce `role="status"` pour les lecteurs d’écran. En cas d’erreur réseau, un bouton `Réessayer` relance le tirage ; en cas de pool épuisé, l’écran « Pool épuisé. » reste affiché tant que la partie n’est pas rejouée.
- **API** : `POST /api/blitz/word` reçoit `{ "minRichness": 1|2|3|4 }` ou l’alias `{ "level": 1|2|3|4 }` (s’ils sont fournis ensemble, les deux doivent être identiques), plus les tableaux facultatifs `usedTargetWords` (au plus 10 000 chaînes de 1 à 64 caractères après `trim`) et `usedRhymeKeys` (au plus 5 000 chaînes de 1 à 64 caractères après `trim`), et renvoie `{ word, phon, rhymeKey, syllables }`. Un pool vide renvoie `409` avec `{ error, code: "blitz_pool_empty" }`. `POST /api/blitz/validate` reçoit `{ "target": "...", "answer": "..." }` et renvoie `{ exists, sameRhyme, richness }`. Les deux routes renvoient `400` pour un corps invalide, un paramètre hors bornes, un tableau mal formé ou trop grand, une chaîne vide/trop longue, un mot de plus de 64 caractères ou une cible inconnue côté validation. Le dictionnaire reste lu uniquement côté serveur.

## Rate limiting

Les routes API (`/api/analyze`, `/api/suggest`, `/api/freestyle/next`, `/api/blitz/word`, `/api/blitz/validate`) sont protégées par un rate limiting **in-memory par instance serverless** (`lib/rate-limit.ts`), sans dépendance externe ni configuration Vercel supplémentaire. Les compteurs sont stockés dans une `Map` en mémoire avec la clé `${route}:${identifiant client}` : chaque route possède son propre quota, une requête sur `/api/analyze` n’affecte donc pas `/api/blitz/validate`. L’identifiant client est l’IP extraite de `x-forwarded-for` (première valeur de la liste), avec repli sur `x-real-ip` puis `unknown` si aucun en-tête n’est disponible. Seuls les handlers `POST` sont limités ; les éventuelles requêtes `GET` et `OPTIONS` ne le sont pas. Le nettoyage des entrées expirées est effectué à chaque appel lorsque la `Map` dépasse 1 000 entrées, sans `setInterval` (non fiable sur Vercel serverless).

| Route | Limite | Fenêtre | Justification |
|---|---:|---:|---|
| `/api/blitz/validate` | 120 req | 60 s | Un joueur rapide peut valider plusieurs mots par minute ; 2 req/s largement suffisant. |
| `/api/blitz/word` | 60 req | 60 s | Un tirage par mot trouvé, plus les skips ; 1 req/s. |
| `/api/freestyle/next` | 60 req | 60 s | Un tirage toutes les 10 s, plus les skips. |
| `/api/analyze` | 30 req | 60 s | Analyse de texte par requête, coût CPU plus élevé. |
| `/api/suggest` | 60 req | 60 s | Autocomplétion, plusieurs requêtes pendant la saisie. |

En cas de dépassement, la route répond `429 Too Many Requests` avec l’en-tête `Retry-After: <secondes>` et le corps JSON `{ "error": "Trop de requêtes. Réessayez dans X secondes.", "retryAfter": X }`. La fenêtre est fixe et démarre à la première requête de la clé ; `resetRateLimit()` vide les compteurs pour les tests. Les requêtes refusées ne prolongent pas la fenêtre.

**Limites de la stratégie** : le compteur est propre à chaque instance serverless (isolate) et n’est ni partagé entre instances ni persistant après un cold start ou un redéploiement. Cela limite les abus simples sans garantir un quota global contre un trafic distribué. Si le trafic augmente ou si un quota partagé devient nécessaire, remplacer le stockage mémoire par Vercel KV / Redis pour un compteur centralisé, un Edge Middleware pour filtrer avant d’atteindre les fonctions, ou Upstash Redis (`@upstash/ratelimit`) ; `lib/rate-limit.ts` peut conserver la même interface (`checkRateLimit`, `RATE_LIMITS`, `getClientIdentifier`) pour limiter les changements dans les routes.

## Données

Le dictionnaire s'appuie sur Lexique 3. La colonne `phon` est conservée telle quelle : il s'agit de la notation phonologique propre à Lexique 3 (proche de X-SAMPA), pas de l'IPA. Le nombre de syllabes vient de la colonne `nbsyll`. Chaque entrée du JSON contient aussi `cgram` (catégorie grammaticale) et `lemme`, utilisés par les filtres Blitz et Freestyle ; ces deux champs sont optionnels à la lecture et valent `null` quand la source ne les fournit pas.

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

Le script lit les colonnes `ortho`, `phon`, `lemme`, `cgram`, `nbsyll` et `freqlemfilms2`, applique les filtres (`freqlemfilms2 >= 0.5`, longueur orthographique <= 16, `nbsyll` entre 1 et 5), fusionne les doublons stricts en gardant la fréquence maximale et des métadonnées `cgram`/`lemme` déterministes, et conserve les variantes de prononciation. Il avertit si des entrées restent sans `cgram`, y compris lorsqu’un JSON existant est simplement lu sans être régénéré. La clé de déduplication inclut `word`, `phon`, `syllables` et `cgram` : deux lignes de `cgram` différents, par exemple `fiche` `NOM` et `fiche` `VER`, restent deux entrées distinctes ; à `cgram` égal, la fréquence maximale gagne. Le seuil abaissé à `0.5` inclut des mots français valides mais rares dans le corpus de sous-titres, comme `salarié` (`freqlemfilms2` max `0.52`). Codes `cgram` réels présents dans le TSV : `VER` (64 929 lignes), `NOM` (48 287), `ADJ` (26 806), `ADV`, `AUX` (88), `PRE`, etc. ; 8 lignes ont un `cgram` vide et aucun `lemme` n'est vide. Avec les données actuelles, 142 694 lignes sont lues, 58 784 filtrées, 56 doublons stricts fusionnés et il reste **83 854 entrées**. `data/muserhyme-dictionary.json` fait **8 528 181 octets (8,53 Mo décimal / 8,13 MiB)**, sous les limites GitHub (100 Mo par fichier) et Vercel (250 Mo par bundle). Il écrit :

- `data/muserhyme-dictionary.json` : liste compacte et triée des entrées, avec `cgram` et `lemme` (`null` si absents) ;
- `data/muserhyme-dictionary.meta.json` : source (`lexique` ou `demo`) et nombre d'entrées.

### Ordre de chargement au runtime

1. `data/muserhyme-dictionary.json` s'il existe et est valide ; les entrées invalides sont ignorées avec un avertissement (`console.warn`) tout en conservant les entrées valides ;
2. sinon `data/muserhyme-demo-words.json` (dictionnaire de démonstration fourni), avec un avertissement journalisé lors de ce repli.

Si le TSV est absent mais que `data/muserhyme-dictionary.json` existe déjà, le script ne le modifie pas. Si ni le TSV ni le JSON complet ne sont présents, le script peut générer le JSON à partir du fichier de démonstration (source `demo`).

Le JSON est lu côté serveur avec `fs` ; il ne doit jamais être importé dans un composant client. Il pèse environ 8,53 Mo (8,13 MiB), au-delà de la limite Vercel de 4,5 Mo pour une réponse HTTP, mais il n’est jamais renvoyé au client : cette limite ne s’applique donc pas à ce fichier sur disque.

## Moteur de rimes

Le moteur est dans `lib/rhyme-engine.ts`. Il est indépendant de React et ne fait aucune phonémisation ni conversion IPA : il travaille uniquement sur les entrées du dictionnaire et les codes Lexique 3.

### Conventions

- **Convention B (approximation documentée, `Rimes`)** : le noyau tonique est la dernière voyelle non-schwa de `phon`. L’accent réel n’est pas détecté ; les verbes en `-er` et quelques mots savants sont des limites connues, non traitées par une règle d’accent inventée.
- **Schwa `°`** : en `Rimes`, le `°` final fait partie du bloc rimant et compte comme une voyelle de rime ; un mot dont la seule voyelle est `°` a pour clé `°`. En `Assonances`, toutes les voyelles du `phon` participent à la séquence, `°` compris.
- **Nasales** : `@`, `5`, `§`, `1` sont des voyelles atomiques dans la notation du projet ; aucune décomposition en voyelle + nasale n’est effectuée.
- **Semi-voyelles** : `j`, `8`, `w` ne sont ni voyelles ni consonnes. Elles ne comptent pas comme syllabe de rime et ne participent ni aux séquences de voyelles ni à celles de consonnes.

### Modes

- **`Rimes`** (sous-titre « Mêmes sons finaux ») : « Sons finaux identiques, de la dernière voyelle accentuée à la fin du mot ». Clé = bloc rimant, de la dernière voyelle non-schwa jusqu’à la fin du mot, coda comprise. Exemples : `amour` → `uR`, `soleil` → `Ej`, `blanche` → `@S°`, `table` → `abl`.
- **`Assonances`** (sous-titre « Mêmes voyelles ») : « Au moins une voyelle du mot cible, dans le même ordre ». Écho vocalique riche : un candidat est retenu s’il partage au moins `N = 1` voyelle avec la séquence complète des voyelles du mot cible, dans le même ordre (sous-séquence, pas nécessairement contiguë). Exemple : `amour` (`a`, `u`) et `jour` (`u`) partagent `u` ; `amours` partage `a`, `u`. `matched` contient une plus longue sous-séquence commune.
- **`Allitérations`** (sous-titre « Mêmes consonnes ») : « Au moins une consonne du mot cible, dans le même ordre ». Écho consonantique riche : un candidat est retenu s’il partage au moins `N = 1` consonne avec la séquence complète des consonnes du mot cible, dans le même ordre (sous-séquence). Toutes les consonnes du mot comptent, pas seulement l’initiale : `bonjour` (`b`, `Z`, `R`) et `jour` (`Z`, `R`) partagent `ZR`. Une initiale vocalique n’est pas disqualifiante si le mot contient une consonne ; `no_key` seulement si la séquence de consonnes est vide.
- **Seuil `N`** : fixé à `1` dans ce MVP, non réglable par l’utilisateur.

### Filtre de syllabes

Actif uniquement en `Rimes`. Il compare `rhymeSyllables`, c’est-à-dire le nombre de voyelles du bloc rimant seulement (y compris `°` final), jamais le nombre total `syllables` du mot. Exemple : `toujours` (`tuZuR`, 2 syllabes totales, 1 syllabe de rime) passe le filtre `syllabes=1` pour `amour`. Le filtre est désactivé en `Assonances` et `Allitérations`.

### Variantes, tri et pagination

- Une graphie peut avoir plusieurs prononciations : toutes les variantes du mot cible sont utilisées ; un candidat est retenu si au moins une variante correspond. Une seule ligne par graphie est retournée, la variante la mieux classée étant conservée.
- Ordre de tri :
  - en `Rimes` : identité phonétique exacte avec une variante cible (homophones) d’abord, puis score composite `0,4 × richesse + 0,5 × log10(1 + fréquence) + 0,8 × [syllabes == syllabes cible]` (la richesse étant la longueur du préfixe commun des blocs rimants plus consonne(s) d’appui immédiatement avant la voyelle tonique), puis fréquence décroissante, mot, phonétique et syllabes ;
  - en `Assonances` : nombre maximal de voyelles communes dans le même ordre (longueur de la plus longue sous-séquence commune), puis fréquence décroissante ;
  - en `Allitérations` : nombre maximal de consonnes communes dans le même ordre (longueur de la plus longue sous-séquence commune), puis fréquence décroissante ;
  - dans tous les modes, ordre déterministe final (`word`, `phon`, `syllabes`).
- En `Assonances` et `Allitérations`, il n’y a pas de critère distinct d’identité exacte : un homophone complet obtient naturellement le nombre maximal de phonèmes communs.
- Sont supprimés : plafond des dérivés directs, statut dérivé, diversification par famille de fréquence, `adjustedRichness` et `effectiveFrequency`. En `Assonances` et `Allitérations`, la fréquence ne passe jamais devant la proximité phonétique ; en `Rimes`, elle est pondérée avec la richesse et le bonus de syllabes dans le score composite.
- Le mode `Lettres` est supprimé : le dictionnaire de rimes est phonétique.
- Pagination : 50 résultats par page par défaut ; une page hors limites est ramenée à la dernière page disponible.
- Tri par sélection de phonèmes : la ligne cible expose `targetPhon`, découpé en boutons cliquables (un par phonème). Sans sélection, l’ordre normal du moteur est conservé. Avec une ou plusieurs sélections, les résultats de la page courante sont réordonnés de façon stable : présence de tous les phonèmes sélectionnés, nombre de phonèmes sélectionnés à la même position depuis la fin, nombre de phonèmes sélectionnés présents, puis ordre normal. Aucun résultat n’est supprimé et le total ainsi que les pages restent inchangés.
- Affichage : les homophones de lemmes différents restent sur des lignes distinctes ; les formes fléchies de même `phon` et de même `lemme` normalisé sont regroupées sous une ligne représentative avec un compteur `×N`, sans modifier le total ni la pagination du moteur.

### États renvoyés

`RhymeSearchResult.status` vaut :

- `ok` : recherche effectuée (la liste peut être vide) ;
- `empty_query` : requête vide après normalisation ;
- `phonetics_unavailable` : mot absent du dictionnaire en mode `rimes`, `assonances` ou `alliterations` ;
- `no_key` : mot présent, mais sans écho exploitable pour le mode demandé (aucune voyelle non-schwa en `Rimes`, aucune voyelle en `Assonances`, aucune consonne en `Allitérations`).

### Limites

- `table` (`tabl`) et `probable` (`pRobabl°`) ne riment pas ensemble en `Rimes` dans les données actuelles, car Lexique 3 marque le `°` de façon incohérente pour le e muet.
- Avec `N = 1`, `Assonances` et `Allitérations` sont très larges (plusieurs milliers de résultats) et les formes fléchies de même fréquence peuvent occuper les premiers rangs ; l’affichage par page en atténue l’impression.
- Les variantes régionales et les règles prosodiques avancées (rime normande, liaison supposée, consonne d’appui) ne sont pas couvertes dans ce MVP.
- Le moteur de rimes n’utilise pas `cgram`/`lemme` : ces champs enrichissent le JSON pour les filtres de tirage Blitz et Freestyle, pas pour le calcul des rimes ; aucune autre modification du schéma n’est nécessaire.

## Limites connues

- **Lexique 3 approximatif** : la source de données contient environ 18 % d'entrées phonologiques incorrectes (Peereman & Dufour, 2003). Exemples : `peur` est codé `2R` au lieu de `9R` et se retrouve isolé dans sa famille ; `table` est codé sans `°` alors que `probable` en porte un ; `triche`, `quiche` et `niche` passent sous le seuil de fréquence 10 et sont absents des pools filtrés.
- **Indicateurs de fréquence bancals** : `freqlemfilms2` est une fréquence de lemme calculée sur un corpus de sous-titres de films. Elle ne reflète ni la fréquence réelle d'une forme donnée, ni son usage poétique ou rap. Le seuil de 10 appliqué à Freestyle et Blitz est arbitraire : il n'existe pas de « bon » seuil universel.
- **Couplage des modes** : les modules partagés (`lib/normalize.ts`, `lib/phonetics.ts`, `lib/dictionary-lookup.ts`, `lib/word-pool.ts`) affectent tous les modes (Dictionnaire, Analyseur, Freestyle, Blitz). Toute modification d'un module partagé doit donc être testée sur les quatre modes.
- **Pools filtrés** : les pools Freestyle et Blitz sont filtrés (seuil de fréquence 10, exclusion des verbes conjugués, déduplication des homophones). Les résultats sont corrects sur les mots courants, mais les mots rares, les homophones moins fréquents et les variantes de prononciation y sont sous-représentés ou écartés.
- **Rate limiting** : le compteur in-memory est propre à chaque instance serverless. Il n'est ni persistant ni partagé entre instances, et utilise une fenêtre fixe. Pour un quota global robuste, il faudrait passer à Vercel KV/Redis, à un Edge Middleware ou à Upstash.
- **Pistes pour une version aboutie** : utiliser une nouvelle source de données (Morphalou, Lexique 3.83), fonder le filtrage sur une fréquence de mot plutôt que de lemme (idéalement dans un corpus littéraire ou rap), normaliser les codes phonétiques (`2`/`9`, `E`/`e`, `O`/`o`) et enrichir les variantes de prononciation.

## Structure

- `app/` : pages (`/`, `/analyseur`, `/freestyle` et `/blitz`), layout, styles, routes API (`/api/analyze`, `/api/suggest`, `/api/freestyle/next`, `/api/blitz/word` et `/api/blitz/validate`), chargement et gestion d'erreur Next.js
- `components/` : navigation partagée, formulaire de recherche, résultats, pagination, statistiques, analyseur de texte, clients freestyle et blitz
- `lib/` : types, chargement du dictionnaire, statistiques, présentation, moteur de rimes, logique de l’analyseur, filtres de mots partagés (`lib/word-pool.ts`), logique freestyle (`lib/freestyle.ts`, `lib/freestyle-pool.ts`, tirages et session), filtres Blitz (`lib/blitz-filters.ts`) et logique blitz (index et pool mémoïsés au chargement du module, tirage avec exclusions, richesse, session). `lib/normalize.ts` centralise la normalisation (NFC, casse, apostrophes, repli des ligatures et suppression des accents) et `lib/phonetics.ts` centralise l’analyse phonétique partagée (découpage, clé de rime, syllabes, support consonantique et sous-séquences communes) utilisée par le moteur, l’analyseur et Blitz. `lib/dictionary-lookup.ts` fournit les tables de lookup partagées et la sélection d’entrée commune ; le résolveur historique de Blitz reste distinct pour préserver ses règles de repli.
- `scripts/` : génération du dictionnaire
- `tests/` : tests unitaires
- `data/` : données de démonstration et fichiers générés
