"""Preview the site locally, with every response marked `Cache-Control: no-cache`.

Plain `python -m http.server` sends no caching headers, so after you edit a file the browser
may keep running its cached copy of a script on a normal reload. With this server it checks
on every load (an unchanged file costs a quick 304), so a reload always shows your edits.

Standard library only:
    .venv/bin/python scripts/serve.py          # http://localhost:8000
    .venv/bin/python scripts/serve.py 9000     # another port
"""
import functools
import http.server
import mimetypes
import socket
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
mimetypes.add_type("text/javascript", ".js")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def in_use(port):
    """Whether something already answers on this port. A plain `http.server` listens on all
    addresses, and macOS would still let this server bind 127.0.0.1 next to it, splitting
    requests between the two."""
    for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as probe:
                probe.settimeout(0.5)
                if probe.connect_ex((host, port)) == 0:
                    return True
        except OSError:
            continue
    return False


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    if in_use(port):
        sys.exit(f"Port {port} is already in use. Is another preview server still running? "
                 f"Stop it (Ctrl+C in its terminal), or pass another port: scripts/serve.py {port + 1}")
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    except OSError as error:
        sys.exit(f"Can't use port {port}: {error.strerror}.")
    with server:
        print(f"Serving {ROOT.name}/ at http://localhost:{port}/ (Ctrl+C to stop)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print()


if __name__ == "__main__":
    main()
