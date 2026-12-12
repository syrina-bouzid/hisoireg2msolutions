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

## Structure

```
agents/
├── api.py        # routes HTTP pour le front
├── commun.py     # chemins, normalisation des prénoms, appel d'un agent texte
├── fiches.py     # fusion profil partagé + complément
├── journal.py    # lecture et ajout dans journaux/<id>.md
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
