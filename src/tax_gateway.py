"""Optional browser-friendly relay for the built-in public tax references.

Run with BUDGET_TAX_CORS_ORIGIN set to the exact origin of the React app.
This process handles public jurisdiction queries, never planner or account data.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from tempfile import gettempdir
from urllib.parse import parse_qs, urlsplit

from .database import Database
from .profiles import COUNTRIES
from .taxes import fetch_tax


class Handler(BaseHTTPRequestHandler):
    def json(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Vary", "Origin")
        origin = os.environ.get("BUDGET_TAX_CORS_ORIGIN")
        if origin and self.headers.get("Origin") == origin:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path != "/tax":
            self.json(404, {"error": "Not found."})
            return
        try:
            params = parse_qs(url.query, max_num_fields=4)
        except ValueError:
            self.json(400, {"error": "Invalid query."})
            return
        country = params.get("country", [""])[0]
        region = params.get("region", [""])[0]
        if country not in COUNTRIES or len(region) > 80:
            self.json(400, {"error": "Invalid jurisdiction."})
            return
        result, live = fetch_tax(self.server.registry, country, region)
        self.json(200, result) if live else self.json(503, {"error": "Published data unavailable."})


def main():
    address = os.environ.get("BUDGET_TAX_HOST", "127.0.0.1")
    port = int(os.environ.get("BUDGET_TAX_PORT", "8777"))
    path = Path(os.environ.get("BUDGET_TAX_CACHE", str(Path(gettempdir()) / "budget-planner-tax.sqlite3")))
    server = ThreadingHTTPServer((address, port), Handler)
    server.registry = Database(path, seed=False)
    print(f"Budget Planner tax gateway running on {address}:{port}/tax", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
