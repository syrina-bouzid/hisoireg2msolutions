# Hi'soire — Kit de branchement Express (App Android → PC Collègue)

> **Mode d'emploi** : Donne simplement ce fichier à **Claude Code** sur ton PC avec la consigne :
> *« Lis `BRANCHEMENT_COLLEGUE_CLAUDE.md` et mets tout en place tout de suite pour recevoir les retours de l'app Android Hi'soire. »*

---

## 1. Mission pour Claude Code

L'application Android native **Hi'soire** (sur le téléphone de mon collègue) doit communiquer en Wi-Fi local avec **mon PC** afin de prouver en direct pendant la démo que les retours saisis par le parent (choix de suite, niveau de lecture ressenti, avis parent, résumé vocal, dessin, mise à jour du profil) sont bien reçus sur un module externe.

### Ce que tu dois faire immédiatement :
1. **Vérifie si ce dossier possède déjà un serveur web/API** (FastAPI, Flask, Express, Next.js, etc.) :
   - **Si oui** : ajoute-y les routes du contrat d'API ci-dessous (avec CORS `*` et écoute sur `0.0.0.0:8000`) et ajoute une page `/reception` qui affiche les retours reçus en temps réel.
   - **Si non (ou si tu veux aller au plus vite)** : crée `reception_collegue.py` avec le code complet fourni en **Section 4** (0 dépendance `pip`, Python 3 standard uniquement) et lance-le.
2. **Démarre le serveur sur `0.0.0.0:8000`**.
3. **Trouve mon adresse IP locale Wi-Fi** (ex. `192.168.x.x` ou `172.20.10.x` en partage de connexion) et vérifie que le port `8000` répond localement (`http://localhost:8000/api/data` et `http://localhost:8000/reception`).
4. **Si je suis sur Windows et que le pare-feu risque de bloquer les connexions entrantes sur le port 8000**, donne-moi la commande exacte (ou autorise le port 8000) pour que le téléphone sur le même Wi-Fi puisse joindre mon PC.
5. **Affiche clairement à la fin** :
   - L'URL à ouvrir dans mon navigateur : `http://localhost:8000/reception`
   - L'IP:port à donner à mon collègue pour son appli Android : `http://<MON_IP_WIFI>:8000`

---

## 2. Contrat d'API exact attendu par l'application Android (`HisoireApi.kt`)

L'application Android utilise `OkHttp` + `kotlinx.serialization` (`ignoreUnknownKeys = true`) vers l'URL configurée dans **Paramètres → URL du serveur collègue**.

### A. Test de connexion & données initiales (obligatoire)
- **Endpoint** : `GET /api/data`
- **Réponse JSON attendue (`200 OK`)** :
```json
{
  "heroes": [],
  "situations": [],
  "backoffice": []
}
```
*(L'app Android possède déjà les 4 familles en local, donc des listes vides ou remplies fonctionnent — l'important est que `GET /api/data` réponde `200 OK` avec ces 3 clés pour afficher « Connecté au serveur ».)*

### B. Réception des retours parent (endpoint principal de la démo)
- **Endpoint** : `POST /api/situations/{situation_id}/feedback`
  - Exemples de `situation_id` : `leo_ch4`, `ines_ch7`, `sacha_ch2`, `nina_ch1`
- **Body JSON envoyé par l'app Android** :
```json
{
  "choix_enfant": "Option 1 : Descendre par la trappe.",
  "avis_enfant": "Parfait",
  "avis_parent": "Super rythme, il a adoré lire ses répliques !",
  "vocal_enfant_texte": "Il veut croiser un dragon gentil"
}
```
- **Réponse JSON attendue par l'app Android (`200 OK`)** :
```json
{
  "ok": true,
  "feedback_id": "FB-001",
  "received_at": "15:12:04",
  "message": "Retours reçus sur le PC du collègue (FB-001)"
}
```

### C. Consultation temps réel par l'interface web locale
- **Endpoint** : `GET /api/feedbacks`
- **Réponse JSON** :
```json
{
  "count": 1,
  "feedbacks": [
    {
      "feedback_id": "FB-001",
      "received_at": "15:12:04",
      "situation_id": "leo_ch4",
      "choix_enfant": "...",
      "avis_enfant": "Parfait",
      "avis_parent": "...",
      "vocal_enfant_texte": "...",
      "drawing_url": "/drawings/leo_ch4.jpg",
      "voice_url": "/voices/leo_ch4.m4a"
    }
  ]
}
```

### D. Endpoints secondaires (dessin, vocal, mise à jour profil enfant)
- `POST /api/situations/{situation_id}/drawing` — `multipart/form-data`, champ `file` (image JPEG) → `200 OK` `{"ok": true}`
- `POST /api/situations/{situation_id}/voice` — `multipart/form-data`, champ `file` (audio `.m4a`) → `200 OK` `{"ok": true}`
- `PUT /api/heroes/{hero_id}` — Body JSON profil enfant (`prenom`, `age`, `classe`, `univers`, `style_graphique`, `niveau_lecture`, `apparence`, `caractere`, `proches`, `gouts_enfant`, `valeurs_parent`) → `200 OK` `{"ok": true}`
- `POST /api/heroes` — même Body JSON (création depuis l'écran d'initialisation ou onglet Parent) → `200 OK` `{"ok": true}`
- `POST /api/backoffice/{enfant}/validate` → `200 OK` `{"ok": true}`

---

## 3. Vérification réseau & démo (30 secondes)

1. Les deux appareils (**PC collègue** et **téléphone Android**) doivent être sur le **même Wi-Fi** (ou le partage de connexion 4G d'un téléphone — souvent plus fiable que les Wi-Fi publics qui isolent les clients !).
2. **Test local sur le PC** :
   - Ouvrir `http://localhost:8000/reception` dans Chrome/Edge.
3. **Connexion depuis le téléphone Android (Hi'soire)** :
   - Onglet **Paramètres** (Code PIN : `1212`).
   - Champ **URL du serveur collègue** : taper `<IP_DU_PC>:8000` (ex. `192.168.1.42:8000`).
   - Appuyer sur **Connecter au PC du collègue** → le statut passe en vert **« Connecté au serveur »**.
4. **Envoi en direct** :
   - Onglet **Parent** → remplir le choix, l'avis enfant, l'avis parent → appuyer sur **Envoyer les retours au module externe**.
   - La carte apparaît automatiquement dans `http://localhost:8000/reception` en moins de 1,5 seconde !

---

## 4. Code autonome prêt à lancer (`reception_collegue.py`, 0 dépendance)

Si tu n'as pas de serveur déjà prêt, crée le fichier `reception_collegue.py` avec ce contenu et lance `python reception_collegue.py` :

```python
from __future__ import annotations

import json
import socket
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

FEEDBACKS: list[dict] = []
PROFILES_LOG: list[dict] = []

RECEPTION_HTML = """<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hi'soire — Réception des retours parents</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f131c; color: #f8fafc; margin: 0; padding: 28px; }
    .wrap { max-width: 920px; margin: 0 auto; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 24px; }
    .sub { color: #94a3b8; font-size: 13px; margin-top: 4px; }
    .pill { background: rgba(52, 211, 153, 0.16); color: #34d399; padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; }
    .empty { background: #1e2536; border: 1px dashed rgba(255,255,255,0.15); border-radius: 16px; padding: 36px; text-align: center; color: #94a3b8; }
    .card { background: #1e2536; border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 16px; padding: 18px 20px; margin-bottom: 14px; }
    .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .badge { background: rgba(245, 158, 11, 0.2); color: #fbbf24; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .time { color: #94a3b8; font-size: 12px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field { background: rgba(255,255,255,0.04); padding: 10px 12px; border-radius: 10px; }
    .label { font-size: 11px; text-transform: uppercase; color: #94a3b8; margin-bottom: 4px; }
    .val { font-size: 14px; font-weight: 500; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <h1>Hi'soire — Module Externe (Réception Parents)</h1>
        <div class="sub">Réception en temps réel des avis parents envoyés depuis l'application Android</div>
      </div>
      <div class="pill" id="status">En écoute...</div>
    </div>
    <div id="list"><div class="empty">En attente d'un retour depuis l'application Android...</div></div>
  </div>
  <script>
    async function poll() {
      try {
        const res = await fetch('/api/feedbacks');
        const data = await res.json();
        document.getElementById('status').textContent = 'Connecté · ' + data.count + ' retour(s)';
        const list = document.getElementById('list');
        if (!data.feedbacks.length) {
          list.innerHTML = '<div class="empty">En attente d\\'un retour depuis l\\'application Android...</div>';
          return;
        }
        list.innerHTML = data.feedbacks.map(f => `
          <div class="card">
            <div class="head">
              <div><span class="badge">${f.feedback_id}</span> <strong style="margin-left:8px">${f.situation_id}</strong></div>
              <div class="time">Reçu à ${f.received_at}</div>
            </div>
            <div class="grid">
              <div class="field"><div class="label">Choix de la suite</div><div class="val">${f.choix_enfant || '—'}</div></div>
              <div class="field"><div class="label">Niveau ressenti (enfant)</div><div class="val">${f.avis_enfant || '—'}</div></div>
              <div class="field"><div class="label">Avis du parent</div><div class="val">${f.avis_parent || '—'}</div></div>
              <div class="field"><div class="label">Résumé vocal enfant</div><div class="val">${f.vocal_enfant_texte || '—'}</div></div>
            </div>
          </div>
        `).join('');
      } catch (e) {}
    }
    poll();
    setInterval(poll, 1500);
  </script>
</body>
</html>"""


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, data: dict, code: int = 200) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path in ("/", "/reception"):
            raw = RECEPTION_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        elif path == "/api/feedbacks":
            self._send_json({"count": len(FEEDBACKS), "feedbacks": FEEDBACKS})
        elif path == "/api/data":
            self._send_json({"heroes": [], "situations": [], "backoffice": []})
        else:
            self._send_json({"detail": "Not found"}, 404)

    def do_PUT(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        payload = json.loads(body.decode("utf-8") or "{}")
        PROFILES_LOG.insert(0, payload)
        print(f"[PROFIL MIS À JOUR] {payload.get('prenom', '?')} -> envies='{payload.get('gouts_enfant', '')}'")
        self._send_json({"ok": True})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else b"{}"
        if path.startswith("/api/situations/") and path.endswith("/feedback"):
            sit_id = path.split("/")[3]
            payload = json.loads(body.decode("utf-8") or "{}")
            fb_id = f"FB-{len(FEEDBACKS) + 1:03d}"
            now = datetime.now().strftime("%H:%M:%S")
            entry = {
                "feedback_id": fb_id,
                "received_at": now,
                "situation_id": sit_id,
                "choix_enfant": payload.get("choix_enfant", ""),
                "avis_enfant": payload.get("avis_enfant", ""),
                "avis_parent": payload.get("avis_parent", ""),
                "vocal_enfant_texte": payload.get("vocal_enfant_texte", ""),
            }
            FEEDBACKS.insert(0, entry)
            print(f"[REÇU {now}] {fb_id} ({sit_id}) -> choix='{entry['choix_enfant']}' | avis='{entry['avis_enfant']}'")
            self._send_json({
                "ok": True,
                "feedback_id": fb_id,
                "received_at": now,
                "message": f"Retours reçus sur le PC du collègue ({fb_id})",
            })
        else:
            self._send_json({"ok": True})


if __name__ == "__main__":
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        local_ip = s.getsockname()[0]
    except Exception:
        local_ip = "127.0.0.1"
    finally:
        s.close()
    print("Serveur de réception Hi'soire démarré !")
    print("  Interface navigateur (PC collègue) : http://localhost:8000/reception")
    print(f"  Adresse à saisir dans l'app Android : http://{local_ip}:8000")
    HTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
```
