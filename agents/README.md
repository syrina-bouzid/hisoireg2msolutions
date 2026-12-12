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
| `MODELE_TRANSCRIPTION` | Nom du modèle faster-whisper (`tiny`, `base`, `small`, `medium`, `large-v3`, `turbo`…) | `medium` |
| `DUREE_VOCAL_MAX_S` | Durée maximale d'un vocal, en secondes | 180, hypothèse |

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

## Transcription

`transcrire(audio, fiche=None)` dans `transcription.py` transforme le vocal de l'enfant en texte, en local avec faster-whisper, sans clé API ni LLM. Aucune route ne l'expose pour l'instant : la route `/transcrire` arrivera avec l'exposition au front et recopiera `duree_audio_s` et `duree_transcription_s` au premier niveau, comme le prévoit le contrat des routes.

- `audio` : chemin de fichier ou contenu brut (`bytes`). Formats testés ou attendus : m4a, mp3, wav, ogg, webm.
- `fiche` : fiche de `charger_fiche()`. Si elle est fournie, le prénom du héros et les noms complets des proches (« Nina, Malo, Mamie Rose ») sont passés au modèle par le paramètre `hotwords` pour fiabiliser leur orthographe.
- Sortie : `{"texte": str, "langue": "fr", "mesures": {"modele", "duree_audio_s", "duree_transcription_s"}}`. Le texte est seulement nettoyé (segments joints, espaces normalisés), jamais corrigé ni reformulé : c'est le parent qui le valide ou le corrige dans l'app.
- Erreurs (`ErreurTranscription`) : fichier illisible ou format non décodable, vocal plus long que `DUREE_VOCAL_MAX_S`, aucun texte reconnu (silence, voix inaudible). La durée est contrôlée avant le chargement du modèle.

Réglages : modèle chargé une seule fois, au premier appel, sur CPU en int8 ; langue forcée à `fr` (la détection automatique se trompe sur les voix d'enfant) ; filtre VAD activé (les silences sont coupés avant la transcription).

Décodage : faster-whisper décode l'audio avec PyAV, qui embarque les bibliothèques FFmpeg : aucun ffmpeg système n'est nécessaire (docstring de `faster_whisper/audio.py` et README officiel : https://github.com/SYSTRAN/faster-whisper). `requirements.txt` borne `av<19` : faster-whisper 1.2.1, dernière version publiée, passe à `av.open()` le paramètre `metadata_errors`, que PyAV 19 n'accepte plus ; avec PyAV 19, aucun fichier ne se décode. La branche `master` de faster-whisper corrige déjà ce point (https://github.com/SYSTRAN/faster-whisper/blob/master/faster_whisper/audio.py) ; la borne pourra être levée à la version suivante.

Noms propres : `hotwords` plutôt qu'`initial_prompt`. Dans le code de faster-whisper 1.2.1 (`WhisperModel.get_prompt`), `hotwords` est ajouté au prompt de chaque fenêtre de 30 s, alors qu'`initial_prompt` ne sert qu'au début et disparaît dès que le prompt est réinitialisé (repli en température au-delà de `prompt_reset_on_temperature`). `hotwords` est ignoré si `prefix` est fourni, ce qui n'est pas le cas ici.

Pré-téléchargement, à lancer avant la démo : `.venv/bin/python -c "import transcription; print(transcription.charger_modele())"`. Le modèle `medium` (dépôt `Systran/faster-whisper-medium`) occupe 1,5 Go dans le cache Hugging Face, `~/.cache/huggingface/hub/models--Systran--faster-whisper-medium` (déplaçable par la variable `HF_HOME`). Mesures sur la VM (aarch64, 2 vCPU, 7 Go) : chargement du modèle 102 s au premier lancement, téléchargement compris ; transcription d'une minute de parole adulte en m4a, 24 à 25,5 s sur trois essais.

Hypothèses :

- 180 s suffisent pour un vocal de demande ; au-delà, le vocal est refusé plutôt que transcrit en plus de 70 s.
- `duree_transcription_s` couvre le décodage et l'inférence, sans le chargement du modèle au premier appel.

Limites :

- Les voix d'enfant sont moins bien transcrites que les voix adultes ; les mesures ci-dessus ont été faites sur une voix adulte (extrait LibriVox du domaine public, hors du dépôt).
- `hotwords` est un indice, pas une contrainte : un nom peut rester mal orthographié, et un nom passé en indice peut apparaître à tort dans un vocal confus.
- Les surnoms (« Mamie » seul) ne sont pas fournis au modèle : seuls le prénom du héros et les noms complets des proches le sont.

## Structure

```
agents/
├── api.py        # routes HTTP pour le front
├── commun.py     # chemins, normalisation des prénoms, appel d'un agent texte
├── fiches.py     # fusion profil partagé + complément
├── journal.py    # lecture et ajout dans journaux/<id>.md
├── mesures.py    # contrôles d'un chapitre calculés en code, sans LLM
├── transcription.py  # vocal → texte, faster-whisper local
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

Transcription : Whisper `medium` converti pour CTranslate2, dépôt `Systran/faster-whisper-medium` (https://huggingface.co/Systran/faster-whisper-medium), nom listé dans `_MODELS` de `faster_whisper/utils.py` (version 1.2.1). Licence des poids : MIT, déclarée sur la fiche Hugging Face de Systran et dans le README officiel d'OpenAI (« Whisper's code and model weights are released under the MIT License », https://github.com/openai/whisper#license).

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
| av (PyAV, dépendance de faster-whisper, bornée `<19`) | 18.1.1 | BSD-3-Clause |
| python-dotenv | 1.2.4 | BSD-3-Clause |
| pytest | 9.2.0 | MIT |
