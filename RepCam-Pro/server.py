"""Optional local server for macOS/Linux/Windows with Python 3 installed."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
import webbrowser
import threading

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs":"text/javascript", ".js":"text/javascript", ".wasm":"application/wasm", ".task":"application/octet-stream"}
    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

if __name__ == "__main__":
    root = str(Path(__file__).resolve().parent)
    address = "http://127.0.0.1:8765/"
    with ThreadingHTTPServer(("127.0.0.1", 8765), partial(Handler, directory=root)) as server:
        print(f"RepCam Pro: {address}\nPress Ctrl+C to stop.")
        threading.Timer(.4, lambda: webbrowser.open(address)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
