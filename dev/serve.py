"""Serve the game for development, telling the browser never to keep old
copies of files. Python's plain http.server lets the browser reuse a
cached script, so after an edit a page can run a mix of old and new
files (which breaks in odd ways). Run from the project folder:

    python3 dev/serve.py [port]      (default 8123)
"""
import http.server
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
http.server.ThreadingHTTPServer(("", port), NoCache).serve_forever()
