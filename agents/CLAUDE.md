# Partie agentique — Feuilleton illustré G2M

Référence complète du projet : docs/CHANTIER.md (fichier local non versionné, exclu par le .gitignore racine). À relire avant toute décision d'architecture, de contrat ou de prompt.
Périmètre : uniquement le dossier agents/. Seule exception : le .gitignore à la racine. Dépôt partagé : ne jamais modifier les autres dossiers.

## Méthode de travail (s'applique à toute session)

- Une branche par modification (feat/…, fix/…, docs/…, chore/…), créée depuis main à jour. Jamais de commit direct sur main.
- Chaque modification se termine par /cloturer : commit en français et MR. Claude ne merge jamais.
- Ne jamais lire, afficher ni modifier .env. L'utilisateur le remplit lui-même.
- Si une consigne contredit le code ou docs/CHANTIER.md, s'arrêter et le signaler avant d'agir.
- Aucun nom de modèle, paramètre d'API, tarif ou licence sans source officielle vérifiée, citée dans la MR.
- Le contrat JSON de docs/CHANTIER.md §5 est figé : on ajoute des champs, on n'en renomme aucun, et tout ajout est signalé dans la MR.
- Toute commande Python passe par l'environnement virtuel agents/.venv.
- Aucun travail sur le tunnel ni sur l'intégration frontend avant la dernière étape de la roadmap.
- Les vérifications ne laissent aucune trace : pas de prompt jetable commité, aucune écriture dans journaux/ ou sorties/ hors des étapes prévues.
- Documentation tenue à jour à chaque MR : README.md (installation, lancement, hypothèses, modèles, bibliothèques et licences), la section « État d'avancement » ci-dessous et docs/RECETTE.md.

## Commandes de vérification

- Syntaxe : `.venv/bin/python -m compileall -q -x '\.venv' .`
- Tests : `.venv/bin/python -m pytest -q` (dès que tests/ existe)
- Import de l'API : `.venv/bin/python -c "import api"`

## Points de contrôle au démarrage

- Présence de .env et de .venv/ (existence seulement, sans lire le contenu)
- Dernière ligne cochée de « État d'avancement »

## Démarrage de session

Avant toute modification, dans cet ordre :

1. Points de contrôle au démarrage (section ci-dessus).
2. Présence de docs/CHANTIER.md et de docs/RECETTE.md. Si l'un manque : arrêt et signalement, sans rien recréer.
3. main à jour depuis origin (avance rapide uniquement), puis branche de la session créée depuis main.
4. Relecture des sections de docs/CHANTIER.md liées à la session. En cas de contradiction avec le prompt : arrêt et signalement avant d'agir.

## Fin de session

1. Les trois commandes de vérification ci-dessus passent.
2. Documentation à jour : README.md, « État d'avancement », docs/RECETTE.md, et .env.example si une variable a été ajoutée.
3. Compte rendu en cinq rubriques, dans cet ordre :
   - Fait
   - Choix à valider
   - Écarts avec le prompt
   - Lignes à reporter dans .env
   - Recette manuelle à exécuter
4. Pas de /cloturer avant la validation explicite de l'utilisateur.

## État d'avancement

- [x] Socle : initialisation
- [x] Socle : commun, journal, fiches, API minimale
- [x] Socle : mesures en code
- [ ] Transcription
- [ ] Scénariste
- [ ] Analyse pédagogique
- [ ] Choix de l'API d'image
- [ ] Illustrateur
- [ ] Relecteur
- [ ] Orchestrateur (génération asynchrone)
- [ ] Démo et livrables
- [ ] Exposition et remise au front
