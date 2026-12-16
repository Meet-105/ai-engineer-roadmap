"""Run axe-core accessibility checks against site pages in Google Chrome.

axe-core is a test-only dependency: it is downloaded once into the project's
virtual environment (.venv/share/axe-core/) and injected into the page; it is
never part of the published site.

    .venv/bin/python scripts/a11y_check.py                          # every page, dark theme
    .venv/bin/python scripts/a11y_check.py --theme light "#/topic/rag-optimization/visual"
"""
import argparse
import functools
import http.server
import json
import mimetypes
import sys
import threading
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
AXE_VERSION = "4.14.1"
AXE_PATH = ROOT / ".venv" / "share" / "axe-core" / f"axe-{AXE_VERSION}.min.js"
mimetypes.add_type("text/javascript", ".js")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def axe_source() -> str:
    if not AXE_PATH.exists():
        AXE_PATH.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://cdn.jsdelivr.net/npm/axe-core@{AXE_VERSION}/axe.min.js"
        AXE_PATH.write_bytes(urllib.request.urlopen(url, timeout=60).read())
    return AXE_PATH.read_text()


def default_routes():
    from check_site import default_routes as routes  # same pages as the functional check
    return routes()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("routes", nargs="*")
    parser.add_argument("--theme", choices=["dark", "light"], default="dark")
    parser.add_argument("--width", type=int, default=1360)
    parser.add_argument("--original", action="store_true", help="open guides in the 'Show original' view")
    args = parser.parse_args()

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}/"
    axe = axe_source()
    total = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(viewport={"width": args.width, "height": 900})
        context.add_init_script(f"localStorage.setItem('theme', '{args.theme}')")
        if args.original:
            context.add_init_script("localStorage.setItem('editor-mode', '1')")  # the original view is editor-only
            slugs = [t["slug"] for t in json.loads((ROOT / "content" / "index.json").read_text())["topics"]]
            context.add_init_script(";".join(f"localStorage.setItem('reading-view:{s}', 'original')" for s in slugs))
        page = context.new_page()
        for route in args.routes or default_routes():
            page.goto(base + route)
            page.wait_for_timeout(2500)
            page.evaluate(axe)
            found = page.evaluate("""async () => {
              const r = await axe.run(document, { resultTypes: ['violations'] });
              return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map(n =>
                n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\\n').slice(1, 2).join(' ').slice(0, 160)), count: v.nodes.length }));
            }""")
            total += len(found)
            print(f"{'ok ' if not found else 'ERR'} {route} ({args.theme}, {args.width}px{', original' if args.original else ''}) violations: {len(found)}")
            for v in found:
                print(f"    [{v['impact']}] {v['id']} x{v['count']}: {v['help']}")
                for n in v["nodes"]:
                    print(f"        {n[:240]}")
        browser.close()
    server.shutdown()
    print(f"\n{total} violation types in total")
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
