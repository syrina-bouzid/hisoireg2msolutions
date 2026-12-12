# Hi'soire — POC Multi-Agents & Compagnon Mobile (Hackathon Hypersphere)

Service hybride (**PWA mobile compagnon audio & droit de regard parent + lettre papier A4 "dont l'enfant est le héros"**) conçu pour redonner le goût de la lecture aux enfants de 6 à 12 ans (CP → CM2).

## Lancer l'application mobile (PWA) & l'API en local

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

Ouvrez ensuite sur votre **téléphone Android (Chrome)** sur le même Wi-Fi : `http://<IP_DE_VOTRE_PC>:8000` (ou via un tunnel `cloudflared` / `ngrok`).

### Tester le workflow CLI (mode simulation sans clé API, ou réel si `OPENAI_API_KEY` est défini)

```powershell
python -m hisoire.cli --situation leo_ch4
```

## Intégrer les voix Kokoro de Marxnight

Collez les pourcentages exacts (`blend`) des voix `Fr_female` et `Fr_male` dans [data/voices_kokoro.json](data/voices_kokoro.json) et installez `kokoro` + `soundfile` dans votre `.venv`. En attendant, `hisoire/audio.py` génère automatiquement un fichier WAV de démonstration pour tester la barre animée, la vitesse et la lecture écran verrouillé sur Android.

## Architecture

- `app.py` : Serveur FastAPI (API génération chapitres, lettre A4, audio Kokoro) + hébergement de la PWA.
- `static/` : PWA mobile-first 3 onglets (**Lecture** adapté 6 ans avec sentier animé, **Parent**, **Paramètres**) + `MediaSession` pour l'audio en veille.
- `data/` : Fiches héros, situations de départ, backoffice et configuration des voix Kokoro (`voices_kokoro.json`).
- `prompts/` : Prompts système des 5 agents (`01_scenariste.md` → `05_relecteur.md`).
- `hisoire/` : Modèles Pydantic, suivi des coûts, pipeline multi-agents, boucle qualité, audio Kokoro et moteur de rendu A4.
- `templates/letter.html` : Mise en page papier A4 imprimable.

## Transparence outils & licences (exigence brief)

- **Python 3.12** (PSF License)
- **FastAPI, Uvicorn, Pydantic, Jinja2, python-dotenv, qrcode** (MIT / BSD)
- **SDK OpenAI** (Apache 2.0) — compatible OpenAI / Mistral / Gemini
- **Kokoro TTS** (Apache 2.0)
- **Code original Hi'soire** : Licence MIT (cadre G2M Solutions / Hypersphere)
