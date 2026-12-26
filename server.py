"""
Squirrel.pdf — Local Python Server (server.py)
Serves the web app (index.html, editor.css, pdf-engine.js, editor.js)
AND exposes REST API endpoints connected to pdf_engine.py (PyMuPDF):
  GET  /api/health   -> backend status & detected Cyrillic font
  POST /api/inspect  -> extract real PDF text blocks & embedded images
  POST /api/export   -> true PDF redaction + Unicode vector export

Runs purely on localhost (127.0.0.1:8765) — 0 bytes leave your device.
"""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import sys
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

# Ensure sibling pdf_engine.py is always importable regardless of cwd
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import pdf_engine  # noqa: E402

MAX_BODY_BYTES = 150 * 1024 * 1024  # 150 MB local PDF limit
ALLOWED_STATIC = {
    "/": "index.html",
    "/index.html": "index.html",
    "/editor.css": "editor.css",
    "/pdf-engine.js": "pdf-engine.js",
    "/editor.js": "editor.js",
}


class SquirrelHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args: Any) -> None:
        print(f"[Squirrel.pdf] {self.address_string()} — {fmt % args}")

    def _set_cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send_json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._set_cors()
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, code: int, data: bytes, content_type: str, filename: str | None = None) -> None:
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self._set_cors()
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY_BYTES:
            raise ValueError(f"Invalid payload size: {length} bytes")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._set_cors()
        self.end_headers()

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]

        if path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "engine": "pymupdf",
                "version": pdf_engine.get_engine_version(),
                "cyrillic_font": pdf_engine.get_primary_cyrillic_font_name(),
            })
            return

        if path in ALLOWED_STATIC:
            fpath = BASE_DIR / ALLOWED_STATIC[path]
            if fpath.is_file():
                ctype, _ = mimetypes.guess_type(str(fpath))
                data = fpath.read_bytes()
                self._send_bytes(200, data, (ctype or "application/octet-stream") + "; charset=utf-8")
                return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]

        if path == "/api/inspect":
            try:
                body = self._read_json()
                pdf_b64 = body.get("pdf_base64", "")
                page_index = int(body.get("page_index", 0))
                mode = str(body.get("mode", "lines"))
                pdf_bytes = base64.b64decode(pdf_b64)
                result = pdf_engine.inspect_pdf_page(pdf_bytes, page_index, mode)
                self._send_json(200, result)
            except Exception as exc:
                traceback.print_exc()
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if path == "/api/export":
            try:
                body = self._read_json()
                out_bytes = pdf_engine.build_edited_pdf(body)
                self._send_bytes(200, out_bytes, "application/pdf", "squirrel-edited.pdf")
            except Exception as exc:
                traceback.print_exc()
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": "Unknown API endpoint"})


def main() -> None:
    parser = argparse.ArgumentParser(description="Squirrel.pdf local PyMuPDF server")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Bind port (default 8765)")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open browser tab")
    args = parser.parse_args()

    url = f"http://{args.host}:{args.port}/"
    server = ThreadingHTTPServer((args.host, args.port), SquirrelHandler)

    print("=" * 60)
    print("  Squirrel.pdf — Local PyMuPDF Backend Started")
    print("=" * 60)
    print(f"  URL:           {url}")
    print(f"  PyMuPDF:       {pdf_engine.get_engine_version()}")
    print(f"  Cyrillic Font: {pdf_engine.get_primary_cyrillic_font_name()}")
    print("  Privacy:       100% local (127.0.0.1 only)")
    print("  Press Ctrl+C to stop.")
    print("=" * 60)

    if not args.no_browser:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Squirrel.pdf] Server stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
