#!/usr/bin/env python3
"""Static server for this clone, with the MIME types the app needs.

Why not `python -m http.server`? On Windows it serves the original
MediaPipe bundle (vision_bundle.mjs) as text/plain, and Chrome then
refuses to execute the module: the page shows only the plain cream
background, no wrapping paper, and the "turn on camera" button does
nothing. The bundle is renamed to vision_bundle.js in this clone, and
this server forces the correct MIME types for .js/.wasm regardless.
"""
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".wasm": "application/wasm",
        ".task": "application/octet-stream",
        ".woff2": "font/woff2",
        ".svg": "image/svg+xml",
    }

    def end_headers(self):
        # always serve the freshest files while developing
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    port = 8000
    root = Path(__file__).resolve().parent
    handler = partial(Handler, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        url = f"http://localhost:{port}/"
        print(f"unwrap me clone: {url}")
        print("For the real camera, open the address above (do NOT add ?fake).")
        print("Press Ctrl+C to stop the server.")
        if "--open" in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
