# Partie agentique — Feuilleton illustré G2M

## But

Un feuilleton illustré envoyé par courrier, une lettre par semaine, dont l'enfant de 6 à 12 ans est le héros. Chaque semaine, l'enfant dicte par un vocal ce qu'il veut voir arriver. Une équipe d'agents IA écrit le chapitre suivant, le fait contrôler, l'illustre et le note avant de le remettre au parent.

Ce dossier contient la partie agentique : un workflow qui tourne de bout en bout sur de vrais modèles, exposé en API HTTP pour l'application mobile de l'équipe.

## Installation

Prérequis : Python 3.12 à 3.14. `faster-whisper` dépend d'`onnxruntime`, qui ne publie pas encore de paquet précompilé pour Python 3.15 sur aarch64, alors que les versions 3.12 à 3.14 s'installent sans compilation.

```bash
cd agents
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env    # puis renseigner les valeurs
```

Variables de `.env` :

| Variable | Rôle | Valeur par défaut |
|---|---|---|
| `ANTHROPIC_API_KEY` | Clé de l'API des agents texte | vide, à renseigner |
| `MODELE_TEXTE` | Identifiant du modèle texte | vide, à renseigner |
| `SCORE_MIN` | Seuil de validation | 7 |
| `ITERATIONS_MAX` | Nombre maximal d'itérations par boucle | 3 |
| `DEBIT_LECTURE_MOTS_MIN` | Débit de lecture à voix haute, en mots par minute (mesure de longueur totale) | 120, hypothèse |
| `TOLERANCE_LONGUEUR` | Écart relatif admis autour de la longueur cible (0,25 = ±25 %) | 0.25, hypothèse |

## Lancement

```bash
cd agents
.venv/bin/uvicorn api:app --host 0.0.0.0 --port 8000

curl -s localhost:8000/fiches              # ["leo","ines","sacha","nina"]
curl -s localhost:8000/journal/Inès        # {"prenom":"ines","journal":"..."} ; 404 si prénom inconnu
```

| Méthode | Route | Sortie |
|---|---|---|
| GET | `/fiches` | liste des identifiants de prénoms disponibles |
| GET | `/journal/{prenom}` | `prenom` normalisé et contenu Markdown du journal (vide s'il n'existe pas encore) ; 404 si prénom inconnu |

Vérifications locales :

```bash
.venv/bin/python -m compileall -q -x '\.venv' .
.venv/bin/python -m pytest -q
.venv/bin/python -c "import api"
```

Les tests n'appellent pas le modèle (client simulé) et n'écrivent jamais dans `journaux/` (dossier temporaire).

## Fiches des enfants

Deux sources, fusionnées par `charger_fiche()` dans `fiches.py` :

1. **Profil partagé** : `data/children_profiles.json` à la racine du dépôt, tenu par l'équipe (ex-`heroes.json`). Il est lu, jamais modifié. Son chemin n'est défini qu'à un endroit, `CHEMIN_PROFILS` dans `fiches.py`. La liste des prénoms disponibles vient de ce fichier.
2. **Complément** : `agents/fiches/<id>.json`, qui ne porte que ce qui manque aux agents : `univers.lieu`, `univers.ton` et `regles_parents` (`interdits`, `valeurs_a_glisser`, `sensibilite`, `duree_lecture_minutes`).

Fusion : complément, puis profil partagé, qui fait foi en cas de doublon ; ses clés restent en anglais. Deux champs sont ajoutés :

- `id` : prénom en minuscules et sans accent (`Inès` → `ines`), utilisé partout (routes, fichiers, journal) ;
- `niveau` : `grade` ramené à `CP`, `CE1`, `CE2`, `CM1` ou `CM2` ; toute autre valeur lève une erreur.

## Appel des agents texte

`appeler_agent(nom, message)` dans `commun.py` envoie le prompt système `prompts/<nom>.md` et le message (texte, ou liste de blocs de contenu pour les images à venir) au modèle de `MODELE_TEXTE`, puis lit la réponse en JSON. Un JSON invalide est relancé une seule fois. Les mesures renvoyées servent au coût : `agent`, `modele`, `appels`, `relances_json`, `tokens_entree`, `tokens_sortie`, `duree_s`. Une variable `MODELE_TEXTE` absente, un refus ou une réponse tronquée lèvent `ErreurAgent`.

Le journal `journaux/<id>.md` reçoit une entrée par chapitre validé ; `prochain_numero()` donne le numéro du chapitre suivant.

## Mesures en code

`mesurer(chapitre, fiche, avis)` dans `mesures.py` contrôle un chapitre sans aucun LLM. Il prend la sortie brute du Scénariste (`titre`, `blocs`, `scenes_illustrees`, `choix`, `memoire`), la fiche fusionnée de `charger_fiche()` et l'avis de niveau (`parfait`, `trop_dur`, `trop_facile` ou `None`). Ses résultats seront transmis à l'Analyse et au Relecteur ; aucune route ne l'expose pour l'instant.

Sortie : `{"conforme": bool, "mesures": [{"nom", "valeur", "attendu", "conforme"}]}`. Une mesure dont `conforme` vaut `null` n'est pas mesurable en code : elle est listée pour l'Analyse et ne compte pas dans l'indicateur global.

| Mesure | Contrôle |
|---|---|
| `nombre_scenes`, `nombre_choix` | exactement 2 scènes illustrées et 2 choix |
| `renvois_scenes` | chaque `apres_bloc` est l'indice d'un bloc existant ; la valeur liste les renvois invalides |
| `voix` | uniquement `parent` et `enfant` ; la valeur liste les voix inconnues |
| `repliques_enfant` | au moins une réplique de l'enfant |
| `longueur_replique_enfant[i]` | nombre de mots de la réplique du bloc `i`, au plus le maximum de la fourchette |
| `moyenne_repliques_enfant` | moyenne des mots des répliques de l'enfant, au moins le minimum de la fourchette ; `null` sans réplique (déjà compté par `repliques_enfant`) |
| `longueur_totale` | nombre de mots lus dans `[cible × (1 − tolérance), cible × (1 + tolérance)]`, cible = `duree_lecture_minutes` × débit |
| `proches` | présence de chaque personnage secondaire (`supporting_characters`) ; conforme si au moins un apparaît |
| `interdit[<interdit>]` | mots interdits trouvés ; conforme si aucun |

Fourchettes des répliques de l'enfant, en crans : CP 3 à 6 mots, CE1 4 à 8, « CE2 et plus » (CE2, CM1, CM2) 1 à 12. Le maximum s'applique à chaque réplique, le minimum à la moyenne des répliques : une réplique courte comme « Oui ! » n'est pas une non-conformité tant que la moyenne atteint le minimum. `trop_dur` descend d'un cran, `trop_facile` monte d'un cran, sans dépasser les extrémités : un CP en `trop_dur` reste au CP, un CM1 en `trop_dur` passe au CE1.

Hypothèses :

- Un mot est un groupe séparé par des espaces contenant au moins une lettre ou un chiffre : la ponctuation isolée ne compte pas, « l'eau » et « peut-être » comptent pour un mot.
- « Jusqu'à 12 mots » ne fixe pas de minimum : le cran « CE2 et plus » accepte de 1 à 12 mots.
- Le texte lu à voix haute, qui sert à la longueur totale et aux proches, regroupe le titre, les blocs et les choix. Les interdits sont aussi cherchés dans la mémoire et les descriptions des scènes, qui guident les illustrations.
- Débit de 120 mots par minute et tolérance de ±25 % : valeurs de départ non sourcées, à ajuster dans `.env` après les premières lectures.
- Un proche est cherché par son nom complet (« Mamie Rose »), sans tenir compte de la casse ni des accents ; un surnom ou un nom partiel n'est pas reconnu.
- Un interdit sans espace est un mot, trait d'union ou apostrophe compris (« loup-garou », « l'ogre ») : il est cherché en mot entier, sans tenir compte de la casse, des accents ni du pluriel simple en `s` ou `x`. « Araignées » trouve « araignée ». Les parties d'un mot composé sont comparées une à une et peuvent être séparées par un trait d'union, une apostrophe ou un espace : « loup-garou » trouve « Loups-Garous » et « loup garou ».

Limites :

- Un interdit contenant un espace est une expression (« perte d'un parent ») : il n'est pas mesurable en code, car il peut être évoqué sans ses mots exacts. Il est listé avec la valeur `non_mesurable` et `conforme` à `null`, pour que l'Analyse le juge.
- Les pluriels irréguliers ne sont pas reconnus : « cheval » ne trouve pas « chevaux », « œil » ne trouve pas « yeux ». Il en va de même pour un mot composé dont une partie a un pluriel irrégulier ou change de forme au pluriel. Les synonymes et les évocations indirectes échappent aussi au code : l'Analyse reste le contrôle de fond.
- Le pluriel simple produit des faux positifs : un interdit « ver » trouve aussi « vers », la préposition.
- Les interdits se saisissent sans article dans les compléments de fiche (« ogre », pas « l'ogre ») : « l'ogre » est un seul mot et ne trouve pas « un ogre ».

## Structure

```
agents/
├── api.py        # routes HTTP pour le front
├── commun.py     # chemins, normalisation des prénoms, appel d'un agent texte
├── fiches.py     # fusion profil partagé + complément
├── journal.py    # lecture et ajout dans journaux/<id>.md
├── mesures.py    # contrôles d'un chapitre calculés en code, sans LLM
├── tests/        # pytest, sans appel réseau
├── prompts/      # un prompt système par agent
├── fiches/       # compléments des fiches (règles des parents, lieu, ton)
├── grilles/      # grille pédagogique
├── references/   # image de référence du héros, par enfant
├── journaux/     # <prenom>.md, une entrée par chapitre validé
├── sorties/      # chapitres JSON et images générées (hors git)
├── requirements.txt
├── .env.example  # noms des variables, sans valeurs secrètes
└── README.md
```

## Hypothèses

- Aucune donnée d'enfant réel : uniquement des fiches fictives.
- Données en fichiers JSON et Markdown, sans base de données.
- Les profils de `data/children_profiles.json` sont la référence : en cas de désaccord avec un complément, le profil l'emporte.
- Les règles des parents, lieux et tons des compléments sont fictifs et validés par le responsable de la partie agentique.

## Modèles

Le modèle texte n'est pas codé en dur : il est lu dans `MODELE_TEXTE` (`.env`). Les appels passent par le SDK officiel `anthropic` (Messages API : https://platform.claude.com/docs/en/api/messages ; SDK Python : https://github.com/anthropics/anthropic-sdk-python).

## Bibliothèques et licences

Versions installées et licences déclarées dans les métadonnées des paquets sur PyPI (https://pypi.org/project/<nom>/).

| Bibliothèque | Version | Licence |
|---|---|---|
| fastapi | 0.168.0 | MIT |
| uvicorn | 0.56.0 | BSD-3-Clause |
| pydantic | 2.14.4 | MIT |
| python-multipart | 0.0.34 | Apache-2.0 |
| anthropic | 2.20.0 | Apache-2.0 |
| faster-whisper | 1.2.1 | MIT |
| python-dotenv | 1.2.4 | BSD-3-Clause |
| pytest | 9.2.0 | MIT |
