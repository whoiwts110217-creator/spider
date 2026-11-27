# serve.py -- open the SPHERE website on this PC:   python serve.py   then go to http://127.0.0.1:8000
# Like "python -m http.server", but it always tells the browser that .js files are JavaScript.
# (On some Windows PCs Python reads "text/plain" for .js from the registry, and the browser then
# refuses to run the page's code.) Only this folder is served, and only to this PC.
import functools
import http.server
import os
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".md": "text/plain"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=HERE))
    print("SPHERE website: http://127.0.0.1:%d   (close this window to stop it)" % PORT)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
