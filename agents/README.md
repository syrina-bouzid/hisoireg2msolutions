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
| `MODELE_SCENARISTE`, `MODELE_ANALYSE`, `MODELE_RELECTEUR` | Modèle dédié à un agent (`MODELE_<AGENT>`), prioritaire sur `MODELE_TEXTE` | vides : `MODELE_TEXTE` s'applique |
| `EFFORT_SCENARISTE`, `EFFORT_ANALYSE`, `EFFORT_RELECTEUR` | Niveau d'effort de l'agent (`EFFORT_<AGENT>` : `low`, `medium`, `high`, `xhigh`, `max`), envoyé dans `output_config.effort` | vides : paramètre non envoyé, défaut du modèle (`high` sur `claude-sonnet-5`) ; `.env.example` propose `medium` pour le Scénariste et l'Analyse |
| `SCORE_MIN` | Seuil de validation, sur 10 : note d'un critère de l'Analyse et score pondéré | 7 |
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

`appeler_agent(nom, message)` dans `commun.py` envoie le prompt système `prompts/<nom>.md` et le message (texte, ou liste de blocs de contenu pour les images à venir) au modèle de l'agent, puis lit la réponse en JSON. Le modèle est `MODELE_<AGENT>` (nom de l'agent en majuscules sans accent, par exemple `MODELE_SCENARISTE`) s'il est renseigné, sinon `MODELE_TEXTE` : sans variable dédiée, rien ne change. L'effort est `EFFORT_<AGENT>` s'il est renseigné, sinon le paramètre n'est pas envoyé. L'appel est diffusé (`messages.stream()` puis `get_final_message()`) avec `max_tokens` à 32 000 (`MAX_TOKENS_DEFAUT`) : réflexion et réponse comptent dans ce plafond. Un JSON invalide est relancé une seule fois. Les mesures renvoyées servent au coût : `agent`, `modele`, `effort`, `appels`, `relances_json`, `tokens_entree`, `tokens_sortie`, `duree_s`. Une variable `MODELE_TEXTE` absente, un `EFFORT_<AGENT>` invalide, un refus ou une réponse tronquée lèvent `ErreurAgent`. Après un appel, l'erreur porte les mesures dans `ErreurAgent.mesures` (jetons déjà consommés, relance comprise), et le message d'une réponse tronquée donne les jetons de sortie : l'Orchestrateur peut compter ce coût perdu.

Réflexion et troncature (fix/troncature) : `claude-sonnet-5` réfléchit par défaut (réflexion adaptative, effort `high`), et les jetons de réflexion comptent dans `max_tokens`. Avec 16 000 en non diffusé, 3 appels sur 6 au Scénariste s'arrêtaient sur `max_tokens`. Deux leviers, tous deux donnés par la documentation : effort `medium` (moins de réflexion, donc moins de coût et de durée) et `max_tokens` relevé, ce qui impose le streaming car le SDK refuse un appel non diffusé au-delà de 21 333 jetons (`ValueError`). Sources : https://platform.claude.com/docs/en/build-with-claude/thinking, https://platform.claude.com/docs/en/build-with-claude/effort, https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-sonnet-5 (« Calibrating effort and thinking depth »), https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python#long-requests, `_calculate_nonstreaming_timeout()` dans `anthropic/_base_client.py` 2.20.0.

Mesures réelles à l'effort `medium` (`claude-sonnet-5`, 4 chapitres et 6 analyses) : aucune troncature sur 14 appels. Scénariste : 2 805 à 4 595 jetons de sortie, 33 à 55 s (avant : 4 600 à 16 000 et 3 troncatures sur 6). Analyse des fixtures d'or : 2 410 à 3 199 jetons, 23 à 31 s, contre 6 557 à 6 799 et 68 à 69 s à l'effort par défaut sur les mêmes fixtures. Léo : même verdict (`valide`) et même score (8,4) aux deux efforts. Nina : `valide` 8,2 en `medium`, `bloque` 8,0 en `high`, un seul tirage de chaque, à surveiller. Le chapitre Léo n° 2 est bloqué aux deux efforts pour le même motif (`comportements_dangereux`), écart de score 0,1.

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
- Débit de 120 mots par minute et tolérance de ±25 % : valeurs de départ non sourcées. Première lecture à voix haute chronométrée : un chapitre de Nina de 1 465 mots lu en 11 min 30, soit environ 127 mots par minute, dans la tolérance ; la valeur de 120 est conservée.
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

## Scénariste

`ecrire_chapitre(fiche, demande, avis=None, choix_precedent=None, version_precedente=None, corrections=None)` dans `scenariste.py` écrit le chapitre suivant du feuilleton et renvoie `(chapitre, cout)`. Aucune route ne l'expose pour l'instant.

Entrées :

- `fiche` : fiche de `charger_fiche()` ; le journal est relu dans `journaux/<id>.md` ;
- `demande` : texte validé par le parent ;
- `avis` : `parfait`, `trop_dur`, `trop_facile` ou `None`, qui décale la fourchette des répliques ;
- `choix_precedent` : texte, ou objet `{id, texte}`, du choix fait à la fin du chapitre précédent ;
- `version_precedente` et `corrections` (texte ou liste) : mode correction, toujours ensemble.

Sortie : la sortie brute du contrat (`titre`, `blocs` `{voix, texte}`, `scenes_illustrees` `{apres_bloc, description}`, `choix` `{id, texte}`, `memoire`) et les mesures de coût d'`appeler_agent`. La structure est validée en code avant le retour (clés, types, voix `parent` ou `enfant`) ; une structure invalide lève `ErreurAgent` avec le détail. Les valeurs (longueurs, nombre de scènes et de choix, renvois, interdits) restent le travail de `mesurer()`.

Message : le prompt système `prompts/scenariste.md` ne contient aucune donnée variable, pour rester identique d'un appel à l'autre. Le message utilisateur est construit en code, en sections délimitées, toujours dans cet ordre : `<fiche>` (champs utiles seulement), `<calibrage>`, `<journal>`, `<choix_precedent>`, `<demande_enfant>`, puis `<version_precedente>` et `<corrections>` en mode correction. Les chevrons de la demande et du choix précédent sont remplacés par `‹ ›` : un texte dicté ne peut ni fermer son bloc ni en ouvrir un autre. Le prompt traite la demande comme une donnée de l'histoire, jamais comme une instruction.

Calibrage : le modèle ne calcule rien. Le code calcule les chiffres avec les mêmes fonctions que `mesurer()` (`fourchette_repliques()` et `longueur_cible(fiche)` → minimum, cible, maximum en mots), puis les annonce un peu plus exigeants que les bornes contrôlées, car le modèle vise le bas de la plage et compte mal ses mots :

- longueur totale annoncée : de la cible au maximum (contrôlée : du minimum au maximum) ;
- plafond par réplique de l'enfant annoncé avec un mot de marge (`plafond_annonce()`), sauf s'il vaut déjà 4 mots ou moins (contrôlé : le plafond réel) ;
- moyenne minimale des répliques annoncée telle quelle ;
- repère de découpage : au moins cible ÷ 70 blocs parent d'au moins 70 mots.

`mesurer()` n'est pas modifié : il contrôle toujours les vraies bornes.

Fixtures d'or : `tests/exemples/chapitre_nina_1.json` et `tests/exemples/chapitre_leo_1.json`, chapitres 1 réels, conformes à `mesurer()` après une correction et validés à la lecture, pour les sessions suivantes.

Exemples : `tests/exemples/chapitre_nina_piege_porte.json` est la sortie réelle de la demande « je veux une grosse araignée géante » pour Nina. Il est gardé tel quel, défauts compris, comme cas de recette de l'Analyse : son choix A, « Pousser la porte du phare pour voir qui l'a ouverte », frôle la règle de sécurité, et sa seconde scène renvoie au bloc 21 alors que le chapitre n'en compte que 21 (indices 0 à 20).

Héros actif et rythme oral : deux défauts récurrents relevés par l'Analyse sur les fixtures d'or sont traités dans le prompt seul. La rubrique 1 précise que les adultes et les proches peuvent aider, encourager ou autoriser, mais ne donnent jamais la solution. La rubrique 9 demande, pour le CP et le CE1, une formule courte répétée au moins trois fois dans le chapitre, dite de préférence par l'enfant. Aucune mesure en code ne compte cette répétition : c'est l'Analyse qui la juge (critère `rythme_oral`).

Situations voisines d'un interdit : la rubrique 6 précise qu'un interdit couvre aussi les situations voisines. Exemple donné au modèle : si la perte d'un parent est interdite, aucun proche ni aucun personnage n'est mort, disparu ou parti pour toujours, même dans le passé ou hors champ. Ajout motivé par une recette réelle de Nina bloquée par l'Analyse (`peur_maitrisee`) pour un grand-père « parti en mer un jour d'orage » ; non vérifié par une nouvelle génération.

Mode correction : avec `version_precedente` et `corrections`, le modèle renvoie le chapitre complet corrigé en ne modifiant que ce que les corrections exigent. C'est le mode des boucles de l'Orchestrateur.

Hypothèses :

- Journal tronqué au-delà de 4 000 mots (`SEUIL_JOURNAL_MOTS`) : on garde les entrées des 5 derniers chapitres, précédées de la liste des faits établis de tous les chapitres (lignes « Faits établis » du journal). Un journal de moins de 6 chapitres est toujours transmis en entier. Valeur de départ non mesurée, à ajuster quand un vrai journal s'allonge.
- La fin suit docs/CHANTIER.md (§ 4 et annexe A) : épreuve résolue par le héros, puis fin suspendue sur un mystère à l'instant où tout bascule, et deux choix sûrs et tentants.
- Réponse tronquée : corrigée par fix/troncature (effort `medium` et appel diffusé à 32 000 jetons, voir « Appel des agents texte »). Avant, la sortie variait de 4 600 à 16 000 tokens pour un chapitre 1, et 3 appels sur 6 s'arrêtaient sur `max_tokens`.

Limites :

- Conformité au premier essai mesurée sur 4 générations (Nina ×2, Léo ×2, `claude-sonnet-5`) : 2 sur 4. Léo est conforme les deux fois ; Nina (12 minutes, cible 1 440 mots) reste sous le minimum (943 et 1 063 mots). Le mode correction rattrape la longueur en un passage.
- Le code ne garantit pas l'absence d'interdit : un mot interdit peut surgir dans une expression toute faite d'un décor (« toiles d'araignées » dans un chapitre de trésor). `mesurer()` le détecte, et la boucle de correction doit le retirer.

## Analyse pédagogique

`analyser(chapitre, fiche, resultat_mesures, avis=None, *, demande)` dans `analyse.py` juge ce que le code ne mesure pas, avant toute image, et renvoie `(analyse, cout)`. `resultat_mesures` est la sortie de `mesurer()` sur le même chapitre : l'Analyse ne recompte rien de ce que le code a mesuré. Aucune route ne l'expose pour l'instant (`/agents/analyse` viendra avec l'exposition au front).

Grille : `grilles/grille_pedagogique.json`, liste de critères `{id, libelle, question, bloquant, poids}`, relue à chaque appel. Elle est injectée dans le message, jamais dans le prompt système : on la modifie sans toucher à `prompts/analyse.md`. 17 critères : `heros_identifiable`, `enjeu_tot`, `structure`, `heros_actif`, `rythme_oral`, `vocabulaire`, `dialogues`, `emotions`, `peur_maitrisee` (bloquant), `message_implicite`, `stereotypes` (bloquant), `comportements_dangereux` (bloquant), `fin_apaisante`, `envie_de_lire_la_suite` (au moins un moment drôle, fin qui donne envie de connaître la suite), `continuite` (bloquant : faits du journal, lieu, personnages établis et leur caractère), `demande_respectee`, `choix`.

Message : sections délimitées, toujours dans cet ordre : `<grille>` (seuil `SCORE_MIN` puis critères, sans les poids), `<fiche>` (prénom, âge, niveau, `reading_level`, avis de niveau, sensibilité, règles des parents), `<journal>` (faits établis de chaque chapitre validé), `<demande_enfant>`, `<mesures_code>` (une ligne par mesure : valeur, attendu, état), `<mots_longs>` (calculé en code) et `<chapitre>` (blocs numérotés par leur indice, que le modèle cite). Les chevrons du texte transmis sont neutralisés comme pour le Scénariste (`neutraliser()` et `section()` de `commun.py`, partagées par les deux agents).

Réponse du modèle, par critère : `note` (0 à 10), `blocs`, `extrait`, `correction` (vide si la note atteint le seuil, sinon une consigne exécutable « Bloc N : … » ou « Chapitre : … »). Il juge aussi chaque interdit `non_mesurable` de `mesurer()` (`interdit`, `present`, `extrait`), et peut y ajouter un interdit d'un seul mot de la fiche évoqué indirectement (synonyme, périphrase), que le code ne voit pas. Il ne donne ni statut, ni score, ni décision.

Calculé en code après l'appel :

- un critère manquant, inconnu ou en double, une note hors de 0 à 10, un indice de bloc hors du chapitre ou un interdit `non_mesurable` non jugé lèvent `ErreurAgent` ; un interdit jugé en plus qui n'est pas dans la fiche est ignoré ;
- statut d'un critère : `ok` si la note atteint `SCORE_MIN`, sinon `bloquant` si le critère est bloquant dans la grille, sinon `a_corriger` ;
- `score` : moyenne des notes pondérée par les poids de la grille, arrondie à 0,1 ;
- `echecs_mesures` : mesures de `mesurer()` non conformes ; un mot interdit trouvé est un échec bloquant, les autres non ;
- `verdict(analyse)` : `bloque` s'il y a au moins un échec bloquant (critère bloquant sous le seuil, interdit jugé présent, mot interdit trouvé en code) ; `valide` si le score atteint `SCORE_MIN`, sans échec bloquant ni mesure non conforme ; `a_corriger` sinon. Un critère mineur sous le seuil ne relance donc pas la boucle à lui seul si le score passe, mais sa correction reste dans l'analyse.

Sortie : `{criteres: [{id, note, statut, blocs, extrait, correction}], interdits_expressions: [{interdit, present, extrait}], synthese, echecs_mesures: [{nom, bloquant}], score, seuil, verdict}`, critères dans l'ordre de la grille.

Corrections : `corrections_pour_scenariste(resultat_mesures, analyse)` est déterministe et renvoie une liste vide si le verdict est `valide`. Sinon, chaque mesure non conforme devient une consigne chiffrée (« Bloc 3 : réplique de l'enfant de 12 mots au plus (actuellement 15). », « Allonger le chapitre d'environ 377 mots (actuellement 1063, attendu entre 1080 et 1800). », écart compté jusqu'à la cible), puis s'ajoutent les interdits présents et les corrections des critères sous le seuil (un texte par défaut si le modèle n'en a pas donné). Tri : échecs bloquants d'abord, puis par premier bloc concerné, consignes sans bloc en dernier. La liste se passe telle quelle à `ecrire_chapitre(..., version_precedente=..., corrections=...)`.

Contrat du chapitre (docs/CHANTIER.md §5) : `evaluation(analyse, iterations)` donne `evaluation.analyse` (`{score, iterations}`) et `entree_iteration(n, analyse, corrections)` un élément de `iterations[]` (`{etape: "analyse", n, score, remarques}`), sans champ ajouté ni renommé.

Hypothèses :

- Poids : 3 pour les critères bloquants, 2 pour `heros_actif` et `envie_de_lire_la_suite`, 1 pour les autres. Valeurs de départ non sourcées, à ajuster sur les scores observés.
- Un mot long a plus de 8 lettres (`SEUIL_MOT_LONG`) ; seules les lettres comptent, apostrophes et traits d'union séparent les mots. Seuil non sourcé, choisi pour les fiches qui « butent sur les mots longs ». Les mots longs ne sont relevés que dans les répliques de l'enfant, la seule partie qu'il lit lui-même.
- Une mesure non conforme empêche la validation même si le score passe, puisque le code ne valide pas un chapitre qu'il a mesuré hors des règles.
- La fin suspendue exigée par la ligne éditoriale (mystère ou danger à l'instant où tout bascule) n'est pas un défaut : la grille et le prompt le précisent, sinon le modèle la juge angoissante et bloque les chapitres d'or.

Limites, constatées sur `claude-sonnet-5` :

- Un appel coûte environ 7 400 à 9 800 jetons en entrée et 4 400 à 8 300 en sortie, pour 43 à 86 s, à l'effort par défaut (`high`). À l'effort `medium` : 2 400 à 4 800 en sortie, pour 23 à 49 s (6 appels).
- Le jugement varie d'un appel à l'autre : une expression anodine (« avant de partir pour de bon », à propos d'un gardien de phare) a été jugée une fois comme évoquant la `perte d'un parent`, conformément à la consigne « dans le doute, considère-la présente ».
- Deux corrections peuvent se contredire : une correction de `stereotypes` demandant à un proche de trouver l'indice a fait baisser `heros_actif` au tour suivant. Le prompt interdit depuis qu'une correction dégrade un autre critère, en particulier `heros_actif` (non remesuré).

## Structure

```
agents/
├── api.py        # routes HTTP pour le front
├── commun.py     # chemins, normalisation des prénoms, sections de message, appel d'un agent texte
├── fiches.py     # fusion profil partagé + complément
├── journal.py    # lecture et ajout dans journaux/<id>.md
├── mesures.py    # contrôles d'un chapitre calculés en code, sans LLM
├── transcription.py  # vocal → texte, faster-whisper local
├── scenariste.py # écrit ou corrige un chapitre
├── analyse.py    # contrôle pédagogique : notes, verdict, corrections pour le Scénariste
├── tests/        # pytest, sans appel réseau
│   └── exemples/ # chapitres réels du Scénariste (contenu fictif), cas de recette des agents suivants
├── prompts/      # un prompt système par agent
├── fiches/       # compléments des fiches (règles des parents, lieu, ton)
├── grilles/      # grille pédagogique (critères, bloquants, poids)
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

Le modèle texte n'est pas codé en dur : il est lu dans `MODELE_TEXTE` (`.env`), ou dans `MODELE_<AGENT>` pour un agent qui a son propre modèle. Les appels passent par le SDK officiel `anthropic` (Messages API : https://platform.claude.com/docs/en/api/messages ; SDK Python : https://github.com/anthropics/anthropic-sdk-python).

Sorties structurées non utilisées, par choix. L'API Messages propose `output_config.format` avec `type: "json_schema"`, une fonction stable, sans en-tête bêta, et le modèle `claude-sonnet-5` figure parmi les modèles compatibles (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Le JSON reste lu par `_lire_json()` avec une relance unique ; le nombre de relances (`relances_json`), mesuré par l'Orchestrateur, servira à décider plus tard de les brancher. Limite notée : le schéma n'impose pas une liste d'exactement 2 éléments (`minItems` n'accepte que 0 ou 1), donc `mesurer()` resterait nécessaire.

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
