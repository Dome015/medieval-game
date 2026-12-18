"""The local helper: serves the game for development, and lets the
editor save maps straight into the project.

    python3 dev/serve.py [port]      (default 8123)

then open http://localhost:8123/editor.html (or index.html).

- Files are sent with "never keep a copy": Python's plain http.server
  lets the browser reuse a cached script, so after an edit a page can
  run a mix of old and new files.
- POST /save  {"path": "js/maps/world/map.js", "content": "..."}
  writes a file. Only files under js/maps/ (.js and .json) and the
  model editor's js/models/edited/*.js can be written.
- GET /changes?map=world  lists the files of that map with the time
  each last changed, so the editor notices edits made by someone else
  (for instance by Claude, working on the same files).

It only listens on this computer (127.0.0.1), never on the network.
"""
import http.server
import json
import os
import re
import sys
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLOWED = re.compile(r"^(?:js/maps/[a-z0-9_-]+/(?:[a-z0-9_-]+/)*[a-z0-9_.-]+\.(?:js|json)"
                     r"|js/models/edited/[A-Za-z0-9_-]+\.js)$")
MAP_NAME = re.compile(r"^[a-z0-9_-]+$")


class Helper(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        if "/changes" not in str(args[0] if args else ""):  # polled often; keep quiet
            super().log_message(fmt, *args)

    def reply(self, status, body):
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/changes":
            name = (parse_qs(url.query).get("map") or [""])[0]
            if not MAP_NAME.match(name):
                return self.reply(400, {"error": "bad map name"})
            folder = os.path.join(ROOT, "js", "maps", name)
            files = {}
            for here, _, names in os.walk(folder):
                for n in names:
                    full = os.path.join(here, n)
                    rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
                    files[rel] = os.path.getmtime(full)
            return self.reply(200, {"files": files})
        if url.path == "/helper":
            return self.reply(200, {"helper": True})
        return super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path != "/save":
            return self.reply(404, {"error": "unknown"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            path, content = body["path"], body["content"]
        except (ValueError, KeyError):
            return self.reply(400, {"error": "bad request"})
        if not isinstance(path, str) or not isinstance(content, str) or not ALLOWED.match(path) or ".." in path:
            return self.reply(403, {"error": "only .js and .json files under js/maps/, and js/models/edited/*.js, can be saved"})
        full = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        part = full + ".part"
        with open(part, "w", encoding="utf-8") as f:
            f.write(content)
        os.replace(part, full)  # never a half-written file
        return self.reply(200, {"ok": True, "path": path, "time": os.path.getmtime(full)})


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # a page asks for some 60 scripts at once
    daemon_threads = True


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
print("Serving the game on http://localhost:%d/  (editor: /editor.html, models: /model-editor.html)" % port)
Server(("127.0.0.1", port), Helper).serve_forever()
