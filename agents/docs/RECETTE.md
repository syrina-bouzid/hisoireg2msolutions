# Recette — partie agentique

## chore/init-agents

- [ ] `python3.14 -m venv .venv` puis `.venv/bin/python -m pip install -r requirements.txt` s'exécutent sans erreur depuis `agents/`
- [ ] `git check-ignore agents/.env agents/.venv/ agents/docs/CHANTIER.md agents/sorties/x.json` (depuis la racine) liste les quatre chemins
- [ ] `git check-ignore agents/sorties/.gitkeep` ne renvoie rien : le marqueur reste suivi
- [ ] `.env.example` ne contient aucune valeur secrète : clé et modèle vides, `SCORE_MIN=7`, `ITERATIONS_MAX=3`
- [ ] Les dossiers `prompts/`, `fiches/`, `grilles/`, `references/`, `journaux/` et `sorties/` existent après un clone

## feat/socle-agents

- [ ] `.venv/bin/python -m pytest -q` passe sans réseau et sans écrire dans `journaux/`
- [ ] `.venv/bin/uvicorn api:app` démarre ; `curl localhost:8000/fiches` renvoie `["leo","ines","sacha","nina"]`
- [ ] `curl localhost:8000/journal/Nina` renvoie `{"prenom":"nina","journal":""}` ; `curl localhost:8000/journal/gaston` renvoie une 404
- [ ] `charger_fiche("Inès")` et `charger_fiche("ines")` renvoient la même fiche : champs de `data/children_profiles.json`, `univers`, `regles_parents`, `id` = `ines`, `niveau` = `CE1`
- [ ] Un appel réel via `appeler_agent` avec un prompt jetable (supprimé ensuite) renvoie un JSON lu, avec `tokens_entree`, `tokens_sortie` et `duree_s`
- [ ] `data/` n'est pas modifié : `git status data/` est vide

## feat/mesures

- [ ] `.venv/bin/python -m pytest -q` passe, tests de `tests/test_mesures.py` compris
- [ ] Pour Nina, le chapitre de test (une réplique de 15 mots, le mot « Araignées ») donne exactement deux non-conformités : `longueur_replique_enfant[3]` et `interdit[araignées]` ; `interdit[perte d'un parent]` vaut `non_mesurable`
- [ ] Le même chapitre avec l'avis `trop_dur` applique la fourchette du CE1 (4 à 8 mots)
- [ ] Une fiche de CP (Léo) avec l'avis `trop_dur` reste sur la fourchette du CP (3 à 6 mots)
- [ ] En CE1 (Inès), une réplique « Oui ! » est conforme quand la moyenne des répliques atteint 4 mots ; seule, elle rend `moyenne_repliques_enfant` non conforme
- [ ] L'interdit `loup-garou` est mesurable et trouve « Loups-Garous » ; seuls les interdits contenant un espace valent `non_mesurable`
- [ ] `.env.example` contient `DEBIT_LECTURE_MOTS_MIN=120` et `TOLERANCE_LONGUEUR=0.25` ; sans ces lignes dans `.env`, les mêmes valeurs s'appliquent
- [ ] `mesures.py` n'est branché sur aucune route
- [ ] `git status data/ agents/journaux/` (depuis la racine) est vide

## docs/methode-sessions

- [ ] `CLAUDE.md` contient « Démarrage de session » juste après « Points de contrôle au démarrage », qui reste en place pour /demarrer
- [ ] `CLAUDE.md` contient « Fin de session » : les trois vérifications, la documentation à jour, le compte rendu en cinq rubriques dans l'ordre et l'attente de validation avant /cloturer
- [ ] Dans `README.md`, « Mesures en code » > « Limites » cite le faux positif « ver » / « vers » et la saisie des interdits sans article
- [ ] Aucun interdit des compléments de `fiches/` ne commence par un article
- [ ] Aucun fichier de code modifié : `git diff main --stat` ne liste que `CLAUDE.md`, `README.md` et `docs/RECETTE.md`

## feat/transcription

Vocaux enregistrés en imitant un enfant, gardés hors du dépôt et hors de `sorties/` (par exemple dans `~/vocaux/`). Commandes lancées depuis `agents/`.

- [ ] Pré-téléchargement du modèle, à lancer avant la démo : `.venv/bin/python -c "import transcription; print(transcription.charger_modele())"` affiche `medium` ; le cache occupe environ 1,5 Go dans `~/.cache/huggingface/hub/models--Systran--faster-whisper-medium`
- [ ] Transcription sans fiche : `.venv/bin/python -c "import sys, json, transcription; print(json.dumps(transcription.transcrire(sys.argv[1]), ensure_ascii=False, indent=2))" ~/vocaux/mamie_rose.m4a`
- [ ] Transcription avec la fiche de Nina : `.venv/bin/python -c "import sys, json, transcription, fiches; print(json.dumps(transcription.transcrire(sys.argv[1], fiches.charger_fiche('nina')), ensure_ascii=False, indent=2))" ~/vocaux/mamie_rose.m4a`
- [ ] Vocal d'environ 20 s qui cite « Mamie Rose » : orthographe notée sans fiche, puis avec la fiche de Nina (attendu : « Mamie Rose » avec la fiche)
- [ ] Vocal qui ne cite aucun proche, transcrit avec la fiche de Nina : aucun nom de la fiche (Nina, Malo, Mamie Rose) ne doit apparaître s'il n'a pas été prononcé (risque d'insertion par les hotwords)
- [ ] Vocal d'une minute en m4a : `duree_transcription_s` noté, attendu sous 30 s (24 à 25,5 s mesurés sur une voix adulte)
- [ ] Vocal silencieux (micro couvert, une dizaine de secondes) : `ErreurTranscription` « Aucune parole reconnue »
- [ ] Le texte rendu n'est ni corrigé ni reformulé : il suit ce qui a été dit, hésitations comprises
- [ ] `transcription.py` n'est branché sur aucune route
- [ ] `git status sorties/ journaux/` est vide
