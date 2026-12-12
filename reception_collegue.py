"""Serveur de réception autonome (0 dépendance) pour le PC du collègue.
Lancement : python reception_collegue.py
Interface temps réel : http://localhost:8000/reception
"""
from __future__ import annotations

import json
import socket
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

FEEDBACKS: list[dict] = []

RECEPTION_HTML = """<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Hi'soire — Réception des retours parents</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f131c; color: #f8fafc; margin: 0; padding: 28px; }
    .wrap { max-width: 900px; margin: 0 auto; }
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
        <h1>Hi'soire — Module Externe (PC Collègue)</h1>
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
    hostname = socket.gethostname()
    try:
        local_ip = socket.gethostbyname(hostname)
    except Exception:
        local_ip = "127.0.0.1"
    print(f"Serveur de réception démarré !")
    print(f"  Interface navigateur (PC collègue) : http://localhost:8000/reception")
    print(f"  Adresse à saisir dans l'app Android : http://{local_ip}:8000")
    HTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
