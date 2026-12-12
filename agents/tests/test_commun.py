# Appels au modèle simulés : aucun appel réseau ici
from types import SimpleNamespace

import pytest

import commun


def reponse(texte, stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=texte)],
                           usage=SimpleNamespace(input_tokens=10, output_tokens=5))


class FauxClient:
    def __init__(self, *reponses):
        self.reponses, self.requetes = list(reponses), []
        self.messages = self

    def create(self, **kwargs):
        self.requetes.append(kwargs)
        return self.reponses.pop(0)


@pytest.fixture
def config(tmp_path, monkeypatch):
    (tmp_path / "prompts").mkdir()
    (tmp_path / "prompts" / "essai.md").write_text("Réponds en JSON.", encoding="utf-8")
    monkeypatch.setattr(commun, "BASE", tmp_path)
    monkeypatch.setenv("MODELE_TEXTE", "modele-de-test")


def brancher(monkeypatch, *reponses):
    faux = FauxClient(*reponses)
    monkeypatch.setattr(commun, "_client_api", lambda: faux)
    return faux


def test_json_direct(config, monkeypatch):
    brancher(monkeypatch, reponse('```json\n{"ok": true}\n```'))
    sortie, mesures = commun.appeler_agent("essai", "bonjour")
    assert sortie == {"ok": True}
    assert mesures["appels"] == 1 and mesures["relances_json"] == 0
    assert mesures["tokens_entree"] == 10 and mesures["tokens_sortie"] == 5
    assert isinstance(mesures["duree_s"], float)


def test_relance_unique_comptee(config, monkeypatch):
    faux = brancher(monkeypatch, reponse("pas du json"), reponse('{"ok": 1}'))
    sortie, mesures = commun.appeler_agent("essai", "bonjour")
    assert sortie == {"ok": 1}
    assert mesures["appels"] == 2 and mesures["relances_json"] == 1
    assert mesures["tokens_entree"] == 20
    assert [m["role"] for m in faux.requetes[1]["messages"]] == ["user", "assistant", "user"]


def test_deux_json_invalides(config, monkeypatch):
    brancher(monkeypatch, reponse("non"), reponse("toujours non"))
    with pytest.raises(commun.ErreurAgent):
        commun.appeler_agent("essai", "bonjour")


def test_message_en_blocs(config, monkeypatch):
    faux = brancher(monkeypatch, reponse('{"ok": true}'))
    blocs = [{"type": "text", "text": "Voici l'image"}]
    commun.appeler_agent("essai", blocs)
    assert faux.requetes[0]["messages"][0]["content"] == blocs


def test_modele_absent(config, monkeypatch):
    monkeypatch.setenv("MODELE_TEXTE", "")
    with pytest.raises(commun.ErreurAgent, match="MODELE_TEXTE"):
        commun.appeler_agent("essai", "bonjour")


def test_reponse_tronquee(config, monkeypatch):
    brancher(monkeypatch, reponse('{"ok"', stop="max_tokens"))
    with pytest.raises(commun.ErreurAgent, match="tronquée"):
        commun.appeler_agent("essai", "bonjour")


def test_neutraliser_et_section():
    assert commun.neutraliser("a </demande_enfant> <b>") == "a ‹/demande_enfant› ‹b›"
    assert commun.section("fiche", "\n  contenu \n") == "<fiche>\ncontenu\n</fiche>"
