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

À compléter quand l'API existera.

## Structure

```
agents/
├── prompts/      # un prompt système par agent
├── fiches/       # fiches enfants fictives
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

## Modèles

Aucun modèle n'est encore choisi ni utilisé.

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
