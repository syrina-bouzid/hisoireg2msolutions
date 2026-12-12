# Recette — partie agentique

## chore/init-agents

- [ ] `python3.14 -m venv .venv` puis `.venv/bin/python -m pip install -r requirements.txt` s'exécutent sans erreur depuis `agents/`
- [ ] `git check-ignore agents/.env agents/.venv/ agents/docs/CHANTIER.md agents/sorties/x.json` (depuis la racine) liste les quatre chemins
- [ ] `git check-ignore agents/sorties/.gitkeep` ne renvoie rien : le marqueur reste suivi
- [ ] `.env.example` ne contient aucune valeur secrète : clé et modèle vides, `SCORE_MIN=7`, `ITERATIONS_MAX=3`
- [ ] Les dossiers `prompts/`, `fiches/`, `grilles/`, `references/`, `journaux/` et `sorties/` existent après un clone
