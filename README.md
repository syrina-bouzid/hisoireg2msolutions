# Hi'soire — Défi G2M Solutions (Hackathon Hypersphere « AI Agents for Good »)

**IMPORTANT: Ce projet utilise la ressource lexicale eManulex, distribuée sous licence Creative Commons BY-NC-SA 3.0. Le fichier Excel original est présent dans le dossier data/. Ses données sont exploitées par le code Python dédié à l'analyse et à la vérification du vocabulaire. Cette licence comporte notamment une restriction relative aux utilisations commerciales (NC – NonCommercial). Toute utilisation commerciale de cette ressource doit faire l'objet d'une autorisation appropriée des ayants droit.**






**Hi'soire** est un feuilleton illustré sur papier (« la lettre dont l'enfant est le héros », CP → CM2) accompagné d'une **application compagnon Android** (lecteur audio en parallèle de la lecture papier avec lecture écran verrouillé + espace parent protégé par code PIN).

## Architecture du dépôt unifié

### 1. Pipeline Multi-Agents & Adaptation CP → CM2 (`agents/`, `tal/`, `utils/`, `main.py`, `data/`)
- Orchestration des agents (Scénariste, Rédacteur multi-voix, Adaptateur de niveau appuyé sur `data/Manulex.xls`, Dessinateur avec cohérence du héros, Relecteur avec boucle de score et suivi des coûts).
- Données de test fictives (aucune donnée d'enfant réel) dans `data/` (`children_profiles.json`, `stories.json`, `generation_config.json`, `heroes.json`, `situations.json`, `stories_backoffice.json`).

### 2. Application Android Compagnon Native Kotlin (`android/`)
Compilée avec Jetpack Compose, Material 3 et AndroidX Media3 (`ExoPlayer` + `MediaSessionService`) :
- **Onglet Lecture (enfant 6–12 ans)** : piste de lecture vectorielle interactive et animée (`UniverseArt.kt`) selon 5 univers (*Médiéval*, *Espace*, *Ninja*, *Aventure*, *Super-Héros*), 4 épisodes locaux embarqués en français (`res/raw/`), contrôles `-10 s` / `ÉCOUTER` / `+10 s`, vitesse de lecture, mode Duo Papier, repère texte synchronisé et lecture en veille.
- **Sécurité Code PIN (`1212`)** : protège les onglets *Parent* et *Paramètres*.
- **Onglet Parent** : édition du profil enfant et de ses envies (`PUT /api/heroes/{id}`), enregistrement vocal micro natif (`MediaRecorder`), dépôt photo de dessin, envoi des retours hebdomadaires vers le module externe (`POST /api/situations/{id}/feedback`), et vue Backoffice avec validation.
- **Onglet Paramètres** : mode démo permettant de basculer entre les 4 familles d'entraînement (*Léo*, *Inès*, *Sacha*, *Nina*), simulation du parcours de **première ouverture** (assistant 3 étapes), choix d'univers et configuration de l'URL serveur.

### 3. API FastAPI & Module de Réception Externe (`app.py`, `hisoire/`, `reception_collegue.py`, `templates/`, `static/`)
- `app.py` : serveur FastAPI (API chapitres, lettre A4 imprimable `templates/letter.html`, synthèse audio, upload dessin/vocal, réception des retours parents et tableau temps réel `/reception`).
- `reception_collegue.py` : serveur autonome zéro dépendance (stdlib Python) exposant `http://localhost:8000/reception` pour la démonstration en direct entre le téléphone Android et un PC distant.
- `BRANCHEMENT_COLLEGUE_CLAUDE.md` : guide complet du contrat d'API pour brancher rapidement l'application Android à un poste externe.

## Démarrage rapide

### Lancer l'API & le tableau de réception temps réel
```powershell
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
# Tableau de réception temps réel : http://localhost:8000/reception
```

### Compiler l'application Android
```powershell
cd android
gradle assembleDebug
adb reverse tcp:8000 tcp:8000
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

## Transparence outils & licences
- **Python 3.12** (PSF License), **FastAPI / Uvicorn / Pydantic / Jinja2** (MIT / BSD)
- **Kotlin / Android Jetpack Compose / Material 3 / Media3 ExoPlayer / OkHttp** (Apache 2.0)
- **Données lexicales Manulex** (référence académique pour l'adaptation CP → CM2)
- **Code original Hi'soire** : Licence MIT (cadre G2M Solutions / Hackathon Hypersphere). Aucune clé API ni donnée d'enfant réel dans ce dépôt.
