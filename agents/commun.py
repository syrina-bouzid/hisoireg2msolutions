# Code partagé : chemins, identifiants normalisés, appel d'un agent texte avec sortie JSON et mesures de coût
import json
import os
import time
import unicodedata
from pathlib import Path

import anthropic
from dotenv import load_dotenv

BASE = Path(__file__).parent          # = Hackathon/agents, quel que soit le dossier courant
load_dotenv(BASE / ".env")

MAX_TOKENS_DEFAUT = 16000             # requête non diffusée : reste sous le délai HTTP du SDK
CONSIGNE_RELANCE = (
    "Ta réponse précédente n'était pas un JSON valide ({erreur}). "
    "Renvoie uniquement le JSON demandé, sans texte autour."
)

_client: anthropic.Anthropic | None = None


class ErreurAgent(RuntimeError):
    """Appel d'agent impossible ou inexploitable (configuration, refus, réponse tronquée, JSON invalide)."""


def normaliser_id(prenom: str) -> str:
    """Identifiant unique d'un prénom pour les routes, les fichiers et le journal : « Inès » → « ines »."""
    decompose = unicodedata.normalize("NFKD", prenom.strip())
    return "".join(c for c in decompose if not unicodedata.combining(c)).lower()


def neutraliser(texte: str) -> str:
    """Remplace les chevrons par ‹ › : un texte transmis à un agent (demande dictée, chapitre)
    ne peut ni fermer sa section du message ni en ouvrir une autre."""
    return texte.replace("<", "‹").replace(">", "›")


def section(nom: str, contenu: str) -> str:
    """Section délimitée d'un message d'agent : <nom>, contenu, </nom>."""
    return f"<{nom}>\n{contenu.strip()}\n</{nom}>"


def _client_api() -> anthropic.Anthropic:
    # Créé au premier appel : l'API démarre même sans clé, seuls les appels aux agents en ont besoin
    global _client
    if _client is None:
        _client = anthropic.Anthropic()
    return _client


def _modele(nom: str) -> str:
    """Modèle de l'agent : MODELE_<AGENT> s'il est renseigné (ex. MODELE_SCENARISTE), sinon MODELE_TEXTE."""
    dedie = os.environ.get(f"MODELE_{normaliser_id(nom).upper()}", "").strip()
    if dedie:
        return dedie
    modele = os.environ.get("MODELE_TEXTE", "").strip()
    if not modele:
        raise ErreurAgent("MODELE_TEXTE est absent ou vide dans agents/.env : renseignez l'identifiant du modèle texte.")
    return modele


def _texte_reponse(rep) -> str:
    # La réponse est une liste de blocs (texte, réflexion…) : on ne garde que le texte
    if rep.stop_reason == "refusal":
        raise ErreurAgent("Le modèle a refusé de répondre.")
    if rep.stop_reason == "max_tokens":
        raise ErreurAgent("Réponse tronquée : max_tokens atteint.")
    return "".join(b.text for b in rep.content if b.type == "text").strip()


def _lire_json(texte: str) -> dict:
    texte = texte.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    try:
        return json.loads(texte)
    except json.JSONDecodeError:
        debut, fin = texte.find("{"), texte.rfind("}")
        if debut == -1 or fin <= debut:
            raise
        return json.loads(texte[debut:fin + 1])


def appeler_agent(nom: str, message: str | list[dict],
                  max_tokens: int = MAX_TOKENS_DEFAUT) -> tuple[dict, dict]:
    """Appelle l'agent dont le prompt système est prompts/<nom>.md, avec le modèle de _modele(nom).

    message : texte, ou liste de blocs de contenu (texte, image…) pour les agents qui reçoivent des images.
    Un JSON invalide est relancé une seule fois ; la relance est comptée dans les mesures.
    Retourne (sortie JSON, mesures pour le coût).
    """
    modele = _modele(nom)
    systeme = (BASE / "prompts" / f"{nom}.md").read_text(encoding="utf-8")
    messages: list[dict] = [{"role": "user", "content": message}]
    mesures = {"agent": nom, "modele": modele, "appels": 0, "relances_json": 0,
               "tokens_entree": 0, "tokens_sortie": 0, "duree_s": 0.0}
    debut = time.time()
    try:
        for tentative in range(2):
            rep = _client_api().messages.create(model=modele, max_tokens=max_tokens,
                                                system=systeme, messages=messages)
            mesures["appels"] += 1
            mesures["tokens_entree"] += rep.usage.input_tokens
            mesures["tokens_sortie"] += rep.usage.output_tokens
            texte = _texte_reponse(rep)
            try:
                return _lire_json(texte), mesures
            except json.JSONDecodeError as e:
                if tentative == 1:
                    raise ErreurAgent(f"JSON invalide après une relance : {e}") from e
                mesures["relances_json"] += 1
                messages += [{"role": "assistant", "content": texte or "(réponse vide)"},
                             {"role": "user", "content": CONSIGNE_RELANCE.format(erreur=e)}]
    finally:
        mesures["duree_s"] = round(time.time() - debut, 1)
    raise AssertionError("inatteignable")
