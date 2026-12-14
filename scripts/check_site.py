"""Serve the site locally and check it in Google Chrome (via Playwright).

It first runs scripts/check_names.py over the deploy set. Then, for every route, it
records console errors, page errors and failed requests.
With --fidelity it also checks each study guide against its shared answer:
  --original   every text constant of the answer is rendered ("Show original")
  default      the clean reading view: every constant is rendered unless it is on the
               reviewed hidden list (scripts/editorial.json), reviewed text is really
               hidden, and no web image is requested unless it is on the keep-list

Run inside the project virtual environment:
    .venv/bin/python scripts/check_site.py                      # all routes
    .venv/bin/python scripts/check_site.py --fidelity           # + clean-view fidelity
    .venv/bin/python scripts/check_site.py --fidelity --original  # + full fidelity, original view
    .venv/bin/python scripts/check_site.py --routes "#/topic/llm-fundamentals" --shots /tmp/shots
    .venv/bin/python scripts/check_site.py --routes "#/topic/llm-fundamentals/visual" --scene-shots /tmp/scenes
"""
import argparse
import functools
import http.server
import json
import mimetypes
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from build_content import parse_elements
from check_names import scan as scan_names

ROOT = Path(__file__).resolve().parent.parent
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/javascript", ".mjs")


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def default_routes():
    manifest = json.loads((ROOT / "content" / "index.json").read_text())
    routes = ["#/", "#/start", "#/capstone", "#/glossary", "#/map", "#/map/concepts"]
    for t in manifest["topics"]:
        routes += [f"#/topic/{t['slug']}", f"#/topic/{t['slug']}/visual"]
    return routes + [f"#/topic/{manifest['topics'][0]['slug']}/map"]  # legacy tab URL


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def conditional_constants(code):
    """Constants used inside a branch of ?:, &&, || or ?? in the rendering program. They
    depend on state (e.g. quiz feedback after an answer), so they may legitimately not be
    on the page until the reader interacts."""
    out, frames, i, n = set(), [False], 0, len(code)
    while i < n:
        c = code[i]
        if c in "\"'`":
            j = i + 1
            while j < n and code[j] != c:
                j += 2 if code[j] == "\\" else 1
            i = j + 1
            continue
        if code.startswith("__dilConstants[", i):
            k = code[i + 16:code.index('"', i + 16)]
            if any(frames):
                out.add(int(k))
            i += 16 + len(k) + 2  # past '"]'
            continue
        if c in "([{":
            frames.append(False)
        elif c in ")]}" and len(frames) > 1:
            frames.pop()
        elif c == ",":
            frames[-1] = False
        elif code.startswith("&&", i) or code.startswith("||", i) or code.startswith("??", i):
            frames[-1] = True
            i += 2
            continue
        elif c == "?" and code[i + 1] != ".":
            frames[-1] = True
        i += 1
    return out


def text_constant_keys(code):
    """Constants the program renders as text: element children, entity values, labels of
    links without children and math sources (KaTeX keeps them in its annotation). Constants
    passed as other props (SVG attributes, colours, ids) never appear as text."""
    keys = set()
    for e in parse_elements(code):
        for k, key, _ in e["consts"]:
            if key is None or (key == "value" and e["kind"] in ("Entity", "math")):
                keys.add(k)
            elif key == "title" and e["kind"] == "Link" and not e["children"] and not any(kk is None for _, kk, _ in e["consts"]):
                keys.add(k)
    return keys


def rendered_text(page):
    return norm(page.eval_on_selector(".g-root", "el => el.textContent"))


def fidelity(page, slug, original):
    """Return (checked, problems, waiting) for one rendered guide. In the clean view the page
    is also switched to "Show original" so the two views can be compared."""
    topic = json.loads((ROOT / "content" / "topics" / f"{slug}.json").read_text())
    program, editorial = topic["answer"]["program"], topic["editorial"]
    ids = set(re.findall(r'"(?:__resolutionId|invocationId|refs)":__dilConstants\["(\d+)"\]', program["code"]))
    conditional = conditional_constants(program["code"])
    text_keys = text_constant_keys(program["code"])
    values = {int(k): norm(v) for k, v in program["constants"].items()
              if k not in ids and int(k) in text_keys and isinstance(v, str) and v.strip()}
    problems = []
    if original:
        full = rendered_text(page)
    else:
        clean = rendered_text(page)
        hidden = set(editorial["hiddenConstants"])
        shown = [v for k, v in values.items() if k not in hidden]
        for k in sorted(hidden & values.keys()):
            v = values[k]
            # only text long and unique enough to tell whether it is on the page
            if len(v) >= 20 and not any(v in other for other in shown) and v in clean:
                problems.append(f"should be hidden: {v[:110]!r}")
        stubs = page.eval_on_selector_all(".g-root .ed-stub", "els => els.length")
        if stubs != len(editorial["hiddenSections"]):
            problems.append(f"expected {len(editorial['hiddenSections'])} hidden-section stubs, found {stubs}")
        if editorial["followups"] and "If you want, I can:" in clean:
            problems.append("follow-up suggestions are visible")
        page.click(".view-toggle button:has-text('Show original')")
        page.wait_for_timeout(700)
        full = rendered_text(page)
        page.click(".view-toggle button:has-text('Clean view')")
        page.wait_for_timeout(300)
        for k, v in values.items():
            if k not in hidden and v not in clean and v in full:
                problems.append(f"missing in the clean view only: {v[:110]!r}")
    waiting = 0
    for k, v in values.items():
        if v not in full:
            if k in conditional:
                waiting += 1
            else:
                problems.append(f"missing: {v[:110]!r}")
    return len(values), problems, waiting


def allowed_images(slug):
    """Image URLs the clean view may load for a topic: the reviewed keep-list."""
    topic = json.loads((ROOT / "content" / "topics" / f"{slug}.json").read_text())
    urls = set()
    for rid in topic["editorial"]["imageKeep"]:
        for img in (topic["answer"]["components"][rid].get("state") or {}).get("images") or []:
            urls.update(u for u in (img.get("thumbnail_url"), img.get("content_url")) if u)
    return urls


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--routes", nargs="*", help="hash routes to visit (default: every page)")
    parser.add_argument("--shots", help="directory for viewport screenshots of each route")
    parser.add_argument("--scene-shots", help="directory for screenshots of every visual-explainer scene")
    parser.add_argument("--fidelity", action="store_true", help="check the rendered guides against the shared answers")
    parser.add_argument("--original", action="store_true", help="open guides in the 'Show original' view")
    parser.add_argument("--theme", choices=["dark", "light"], default="dark")
    parser.add_argument("--width", type=int, default=1360)
    parser.add_argument("--headed", action="store_true")
    args = parser.parse_args()

    server = serve()
    base = f"http://127.0.0.1:{server.server_address[1]}/"
    routes = args.routes or default_routes()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    problems = 0
    names, _ = scan_names()
    if names.findings:
        problems += 1
        print("ERR original names in the deploy set (scripts/check_names.py):")
        for f in names.findings[:10]:
            print(f"     {f}")
    else:
        print(f"ok  no original names in the deploy set ({names.files} files)")

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=not args.headed)
        context = browser.new_context(viewport={"width": args.width, "height": 1400 if args.scene_shots else 900}, color_scheme=args.theme)
        context.add_init_script(f"localStorage.setItem('theme', '{args.theme}')")
        if args.original:
            slugs = [t["slug"] for t in json.loads((ROOT / "content" / "index.json").read_text())["topics"]]
            context.add_init_script(";".join(f"localStorage.setItem('reading-view:{s}', 'original')" for s in slugs))
        page = context.new_page()
        log = []
        page.on("console", lambda m: m.type in ("error", "warning") and log.append(f"console.{m.type}: {m.text}"))
        page.on("pageerror", lambda e: log.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: log.append(f"requestfailed: {r.url} {r.failure}"))
        page.on("response", lambda r: r.status >= 400 and log.append(f"HTTP {r.status}: {r.url}"))
        web_images = []
        page.on("request", lambda r: "images.openai.com" in r.url and web_images.append(r.url))

        for route in routes:
            log.clear()
            web_images.clear()
            page.goto(base + route, wait_until="domcontentloaded")
            page.wait_for_selector("#main", timeout=20000)
            is_guide = re.fullmatch(r"#/topic/[^/]+(/guide.*)?", route) is not None
            if is_guide:
                page.wait_for_selector(".g-root, .g-fallback, .state-msg", timeout=30000)
            page.wait_for_timeout(900)
            info = page.evaluate("""() => ({
                fallback: !!document.querySelector('.g-fallback'),
                unknown: [...new Set([...document.querySelectorAll('.g-unknown')].map(e => e.dataset.element))],
                titles: document.querySelectorAll('.g-title').length,
                code: document.querySelectorAll('.g-codeblock').length,
                math: document.querySelectorAll('.g-math').length,
                rawMath: document.querySelectorAll('.g-math--raw').length,
                images: document.querySelectorAll('.g-image img').length,
                brokenImages: [...document.querySelectorAll('.g-image img')].filter(i => i.complete && i.naturalWidth === 0).length,
                overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
            })""")
            notes = []
            bad_check = False
            if is_guide:
                slug = route.split("/")[2]
                notes.append(f"titles={info['titles']} code={info['code']} math={info['math']} images={info['images']}")
                if info["fallback"]:
                    notes.append("FALLBACK RENDERED")
                if info["unknown"]:
                    notes.append(f"unknown elements={info['unknown']}")
                if info["rawMath"]:
                    notes.append(f"unrendered math={info['rawMath']}")
                if args.fidelity:
                    total, issues, waiting = fidelity(page, slug, args.original)
                    notes.append(f"fidelity={'ok' if not issues else f'{len(issues)} issues'} of {total} ({waiting} shown after interaction)")
                    if issues:
                        bad_check = True
                    for m in issues[:8]:
                        notes.append(f"  {m}")
                if not args.original:
                    # rendered <img> elements too: lazy loading defers requests for images below the fold
                    in_dom = page.eval_on_selector_all(".g-root img", "els => els.map(e => e.src).filter(s => s.includes('images.openai.com'))")
                    unexpected = sorted(set(web_images + in_dom) - allowed_images(slug))
                    notes.append(f"web-images={len(set(web_images))}")
                    if unexpected:
                        bad_check = True
                        notes.append(f"  {len(unexpected)} web images loaded that are not on the keep-list, e.g. {unexpected[0][:90]}")
            if info["overflow"]:
                notes.append("horizontal overflow")
            if shots:
                name = re.sub(r"[^a-z0-9]+", "_", route.lower()).strip("_") or "home"
                page.screenshot(path=str(shots / f"{name}.png"), full_page=False)
            if args.scene_shots and route.endswith("/visual"):
                out = Path(args.scene_shots)
                out.mkdir(parents=True, exist_ok=True)
                slug = route.split("/")[2]
                for scene in page.query_selector_all(".scene"):
                    scene.scroll_into_view_if_needed()
                    page.wait_for_timeout(500)
                    scene.screenshot(path=str(out / f"{slug}__{scene.get_attribute('id')}.png"))
                notes.append(f"scenes={len(page.query_selector_all('.scene'))}")
            bad = [l for l in log if "favicon" not in l]
            status = "ok " if not bad and not info["fallback"] and not bad_check else "ERR"
            problems += status == "ERR"
            print(f"{status} {route} {' '.join(n for n in notes if not n.startswith('  '))}")
            for n in notes:
                if n.startswith("  "):
                    print(n)
            for l in bad[:10]:
                print(f"     {l[:300]}")
        browser.close()
    server.shutdown()
    print(f"\n{len(routes)} routes checked, {problems} with problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
