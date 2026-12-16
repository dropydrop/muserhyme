# MuseRhyme — décisions figées et prompts de réalisation

## 1. Décisions techniques figées

- **Stack** : Next.js App Router + TypeScript + Tailwind, déploiement Vercel, interface en français.
- **MVP** : dictionnaire de rimes sur une page ; recherche par mot ; trois modes (`lettres`, `assonances`, `allitérations`) ; filtre facultatif de 1 à 5 syllabes ; 50 résultats par page ; quelques statistiques. Pas encore de freestyle, jeu, analyseur ni filtre avancé par phonèmes.
- **Phonétique** : conserver sans conversion les codes de la colonne `phon` de Lexique 3. Attention : ce n'est pas du SAMPA standard strict, mais la notation phonologique propre à Lexique 3, proche de X-SAMPA, avec un caractère par phonème. C'est cette notation que l'on appellera « SAMPA » dans les échanges du projet, en gardant cette précision dans le code et la documentation.
- **Inventaire documenté Lexique 3** : voyelles `a i y u o O e E ° 2 9 5 1 @ § 3` ; semi-voyelles `j 8 w` ; consonnes `p b t d k g f v s z S Z m n N l R x G`. L'inventaire réellement présent dans le TSV fourni contient 38 caractères distincts ; `3` est documenté par le manuel mais absent de ce fichier précis. Ne pas déduire la classe d'un phonème uniquement de sa casse.
- **Moteur amélioré** : ne pas reproduire le mélange actuel entre IPA produit par eSpeak et codes Lexique. Le TSV est la source phonétique de référence. Pas de phonémisation heuristique présentée comme fiable pour un mot absent : en modes phonétiques, afficher clairement que le mot n'est pas dans le lexique ; le mode orthographique reste disponible. Pas d'API ni de moteur WASM dans le MVP.
- **Sens des trois modes** : `lettres` compare les terminaisons orthographiques ; `assonances` compare la dernière voyelle phonémique ; `allitérations` compare la consonne initiale (sens linguistique du terme). Il n'y a pas de quatrième mode de rime phonétique dans le MVP. Ces règles doivent être implémentées et testées explicitement, pas déduites de l'ancien code.
- **Syllabes** : utiliser `nbsyll` de Lexique 3 pour les entrées du dictionnaire. Ne pas recalculer les syllabes de ces entrées avec Pyphen ou une heuristique JS. Les mots absents du lexique n'ont pas de nombre de syllabes fiable.
- **Données** : script TypeScript de construction à partir de `data/lexique.tsv`, filtres historiques par défaut `freqlemfilms2 >= 5`, longueur orthographique <= 16 et `nbsyll` entre 1 et 5. Conserver les variantes phonétiques réellement distinctes ; fusionner les doublons stricts ; ne pas fusionner deux prononciations différentes d'une même graphie. Un index compact JSON généré est commité dans le dépôt et lu côté serveur avec `fs`. Le TSV de 25 Mo n'est pas requis au runtime Vercel ; il peut rester local/non commité. Si le TSV est présent, le script régénère le JSON ; s'il est absent, l'application utilise le JSON déjà commité ; si les deux manquent, utiliser le petit dictionnaire de démonstration fourni.
- **Format de données** : stocker les entrées de base une seule fois (graphie, phonèmes, syllabes, fréquence utile, éventuellement lemme/catégorie si nécessaire). Construire les index de recherche côté serveur à partir de ces entrées ; éviter trois gros index redondants sérialisés sans mesure démontrant leur utilité.
- **Architecture** : séparation simple `lib/` (données, normalisation, moteur, types), `components/` et `app/`. Types et fonctions métier réutilisables ; pas de routes vides ni de framework de plugins anticipé. Garder les signatures assez génériques pour ajouter plus tard les autres modes.
- **Validation** : travail en trois phases distinctes. L'agent s'arrête après chaque phase, résume les fichiers modifiés, commandes lancées, tests et problèmes ; aucune phase suivante sans validation manuelle.
- **Qualité** : priorité à la justesse des résultats plutôt qu'à la reproduction à l'identique des défauts de l'ancien moteur. Documenter les limites et ne jamais inventer une transcription.

## 2. Données de démonstration

Le fichier `muserhyme-demo-words.json` fourni séparément contient 180 graphies extraites du TSV Lexique 3 fourni par l'utilisateur, avec leur transcription `phon`, leur `nbsyll` et leur fréquence. Ce sont des données extraites, pas des transcriptions inventées. Le script de build doit les utiliser uniquement comme dernier recours si le TSV et le JSON complet sont absents.

Le TSV inspecté contient 142 694 lignes. Avec les filtres ci-dessus, on obtient 40 519 lignes avant déduplication et environ 38 230 graphies distinctes. Les chiffres exacts doivent être recalculés par le script, pas codés en dur.

## 3. Prompt maître — à envoyer en premier à l'agent

Tu travailles dans le dépôt GitHub `MuseRhyme`. Tu es un agent de développement autonome, mais tu dois respecter une validation humaine entre trois phases. L'utilisateur n'est pas développeur : explique les choix et les résultats simplement, ne lui délègue pas les arbitrages techniques ordinaires.

### Objectif
Porter un dictionnaire de rimes français existant (anciennement Python + Streamlit) vers Next.js App Router + TypeScript + Tailwind, déployable sur Vercel. Le MVP comprend uniquement : recherche d'un mot, modes Lettres / Assonances / Allitérations, filtre de syllabes facultatif, résultats paginés à 50, statistiques simples et interface française responsive. Aucun mode freestyle, jeu, analyseur de poème ou filtre avancé par phonèmes dans cette version.

### Règles non négociables
1. Commence par inspecter le dépôt, son état Git, les fichiers et les scripts existants. Ne remplace pas une configuration fonctionnelle sans raison. Signale les incertitudes avant une modification destructive.
2. Respecte les décisions de la section « Décisions techniques figées » de ce document. En particulier, la colonne `phon` de Lexique 3 utilise le codage phonologique propre à Lexique, proche de X-SAMPA, et non l'IPA. Ne convertis pas ces chaînes en IPA et ne les traite pas comme de simples lettres sans connaître l'inventaire des phonèmes.
3. Un symbole de la notation Lexique correspond à un phonème. Tokenise donc `phon` en unités phonémiques selon l'inventaire documenté ; ne découpe pas des séquences telles que `§`, `@`, `°`, `5`, `1`, `8`, `2`, `9`, `E`, `O`, `R`, `S`, `Z`, `N` ou `G` en plusieurs éléments.
4. Ne mélange jamais les transcriptions IPA d'eSpeak avec les codes Lexique. Pas d'API externe, pas de dépendance payante, pas de phonémisation heuristique présentée comme exacte dans le MVP.
5. Pour une graphie absente du dictionnaire, ne fabrique pas de phonétique ni de nombre de syllabes. Le mode Lettres peut fonctionner ; les modes phonétiques doivent afficher un message explicite d'indisponibilité.
6. Préserve les variantes phonétiques réelles d'une même graphie. Déduplique seulement les doublons stricts (même graphie normalisée, même phon, même nombre de syllabes) et agrège leur fréquence de façon cohérente (par exemple maximum, pas somme artificielle des mêmes lignes grammaticales).
7. Les accents doivent être conservés pour les comparaisons orthographiques. Normalise Unicode en NFC et la casse ; ne supprime pas automatiquement les accents, car cela confondrait des graphies distinctes.
8. Les entrées du dictionnaire utilisent `nbsyll` du TSV. Le filtre de syllabes est exact. Ne recalcule pas ces valeurs avec une heuristique.
9. Le TSV n'est pas requis au runtime Vercel. Le dépôt doit contenir le JSON compact généré et la démo. Le script de génération doit pouvoir régénérer ce JSON si le TSV est disponible localement.
10. N'ajoute pas d'abstractions, de routes ou de dépendances pour des fonctions futures non présentes dans le MVP.

### Données Lexique 3
Le fichier est un TSV avec en-têtes. Champs utiles : `ortho`, `phon`, `nbsyll`, `freqlemfilms2`, et éventuellement `lemme`, `cgram`. Filtres historiques : fréquence de lemme `freqlemfilms2 >= 5`, `ortho` de longueur <= 16, `nbsyll` de 1 à 5. Vérifie les valeurs manquantes et les types ; ne suppose pas que toutes les lignes sont valides. Le jeu fourni comporte plusieurs lignes pour une même graphie, notamment selon les catégories grammaticales et les prononciations.

### Organisation attendue
Garde une structure simple et lisible. Sépare au minimum :
- le chargement et les types des données ;
- les fonctions de normalisation et de traitement phonémique ;
- le moteur de recherche et son scoring ;
- les composants UI ;
- le script de génération des données et ses tests.

Le code métier doit être indépendant de React afin de pouvoir être réutilisé plus tard par un freestyle, un jeu ou un analyseur. N'implémente pas ces fonctionnalités maintenant.

### Validation et méthode
Travaille uniquement sur la phase demandée dans le prompt qui suit. Ne passe jamais automatiquement à la suivante. À la fin, donne : fichiers créés/modifiés, décisions prises, commandes exécutées, résultats des tests/build, limites restantes et éventuelles questions réellement bloquantes. Si un test échoue, corrige-le avant de déclarer la phase terminée. Ne prétends jamais qu'une commande ou un test a réussi si tu ne l'as pas exécuté.

## 4. Phase 1 — fondations et données

Après avoir lu le prompt maître, réalise uniquement la phase 1.

1. Inspecte le dépôt et confirme la stack réellement présente. Si le dépôt est vide, initialise proprement Next.js App Router, TypeScript et Tailwind avec les versions stables compatibles disponibles dans l'environnement. N'ajoute pas de bibliothèque inutile.
2. Mets en place les types de données et la structure minimale `lib/`, `data/`, `scripts/`, `tests/` adaptée au projet.
3. Écris le script de génération TypeScript qui lit `data/lexique.tsv` si présent, valide les colonnes utiles, applique les filtres décidés, conserve les variantes de prononciation, déduplique les doublons stricts et génère un JSON compact et déterministe.
4. Le JSON généré doit être une liste compacte d'entrées sources, pas trois index redondants. Le chargement se fera côté serveur ; le fichier ne doit jamais entrer dans le bundle client.
5. Si le TSV est absent, le script doit pouvoir utiliser `data/muserhyme-demo-words.json`. Si le JSON complet existe déjà et le TSV est absent, ne l'écrase pas par la démo.
6. Le chargement runtime doit privilégier le JSON complet commité ; la démo est le dernier recours. Gère proprement les erreurs de fichier et expose une information permettant à l'UI d'indiquer si elle utilise le dictionnaire complet ou la démo.
7. Ajoute des tests pour les colonnes manquantes, valeurs invalides, filtres, déduplication stricte, variantes phonétiques conservées, et ordre déterministe du JSON.
8. Ajoute un README court indiquant comment placer le TSV, générer le JSON et lancer le projet.

Ne construis pas encore l'interface complète ni le moteur de rimes. Lance les tests et un build si le projet est déjà suffisamment initialisé. Arrête-toi et présente le bilan de phase 1 pour validation manuelle.

## 5. Phase 2 — moteur phonétique et tests

À lancer uniquement après validation de la phase 1.

Implémente le moteur métier indépendant de React. Le moteur doit exploiter des unités phonémiques Lexique 3, jamais les caractères de l'IPA ni une segmentation naïve en lettres sans validation.

### Règles fonctionnelles
- `lettres` : comparer les suffixes orthographiques après normalisation NFC + minuscules, accents conservés. Le mot cible lui-même est exclu des résultats.
- `assonances` : comparer la dernière voyelle phonémique, en utilisant les classes de phonèmes documentées par Lexique 3. Ne pas inclure les consonnes dans la clé.
- `allitérations` : comparer la consonne initiale (premier phonème consonantique en position initiale), conformément au sens du terme. Ne pas réutiliser l'ancien calcul des consonnes finales. Si le mot commence par une voyelle, il n'a pas de clé d'allitération initiale.
- Le filtre de syllabes compare strictement `nbsyll`.
- Une graphie peut avoir plusieurs prononciations : un candidat est retenu si au moins une variante correspond ; ne pas afficher plusieurs fois la même graphie. Conserve en interne la variante qui a produit le meilleur match.
- Le tri doit être déterministe et cohérent avec le mode : longueur du suffixe commun pour `lettres` ; correspondance phonémique exacte pour `assonances` et `allitérations` ; fréquence Lexique en départage. Pas de score arbitraire ni d'intersection de sets qui perd l'ordre des phonèmes.
- Si le mot cible est absent du dictionnaire, les modes phonétiques renvoient un état explicite « phonétique indisponible », pas une liste basée sur une approximation inventée.

### Tests obligatoires
Utilise des entrées réelles du dictionnaire pour couvrir :
- recherche d'un mot connu et de ses variantes ;
- exclusion du mot lui-même ;
- distinction entre rime phonétique et assonance ;
- allitération sur le début du mot ;
- filtre de syllabes exact ;
- mots accentués ;
- homographes/prononciations multiples ;
- graphie inconnue ;
- déduplication des résultats ;
- stabilité du tri et pagination côté fonction si celle-ci est métier.

Ajoute des tests unitaires avec résultats attendus explicites. Si une règle linguistique est ambiguë, documente la convention retenue et écris un test qui la verrouille. Ne prétends pas couvrir toutes les variantes régionales du français.

À la fin, donne quelques exemples concrets de mots testés et les résultats obtenus, puis arrête-toi pour validation manuelle. N'implémente pas encore l'interface complète.

## 6. Phase 3 — interface et intégration

À lancer uniquement après validation de la phase 2.

Construis l'interface MVP en français avec Next.js App Router + Tailwind :
- titre et courte description ;
- champ de recherche du mot ;
- sélecteur Lettres / Assonances / Allitérations ;
- filtre de syllabes facultatif (Toutes, 1, 2, 3, 4, 5) ;
- statistiques globales simples (mots, terminaisons, voyelles, consonnes, si ces métriques sont définies proprement) ;
- résultats sous forme de liste/table lisible, 50 par page ;
- pagination ;
- états vide, chargement, erreur, mot absent et dictionnaire de démonstration ;
- affichage clair du nombre de résultats et du filtre actif.

Contraintes :
- l'interface doit rester sobre, rapide, responsive et accessible au clavier ;
- les données volumineuses et les index restent côté serveur ; ne les importe pas dans les composants client ;
- pas de requête externe ni de service payant ;
- pas de mode freestyle/jeu/analyseur ni de filtre avancé par phonèmes ;
- ajoute les métadonnées de base et un README de lancement/déploiement Vercel ;
- conserve les fonctions métier testées de la phase 2, sans réécrire leur logique dans les composants.

Lance lint, tests et build de production. Corrige les erreurs. Vérifie les cas manuels : recherche accentuée, mot absent, chaque type de rime, filtre syllabes, pagination et fallback démo. Arrête-toi et présente le bilan final ; ne déploie pas sans demande explicite.

## 7. Liste de vérification manuelle pour l'utilisateur

Après chaque phase, il suffit de vérifier avec l'agent :
1. Est-ce qu'il a bien arrêté son travail à la fin de la phase ?
2. Est-ce qu'il a indiqué les fichiers touchés et les tests réellement exécutés ?
3. Est-ce qu'il a signalé clairement les problèmes, au lieu de les masquer ?
4. Est-ce que le résultat visible correspond au périmètre prévu ?

Tu peux ensuite copier-coller le bilan de l'agent ici pour que je fasse une revue avant de lui donner le prompt de la phase suivante.
