"""Serve the site locally and check it in Google Chrome (via Playwright).

It first runs scripts/check_names.py over the deploy set. Then, for every route, it
records console errors, page errors and failed requests.
With --fidelity it also checks each study guide against its shared answer:
  --original   every text constant of the answer is rendered ("Show original"), and the
               adapted guides' code blocks and program text show their shared version
  default      the clean reading view: every constant is rendered unless it is on the
               reviewed hidden list (scripts/editorial.json), reviewed text is really
               hidden, adapted guides show each replacement instead of its original
               (editorial.json "adapted"), and no web image is requested unless it is on
               the keep-list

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


# Wording that belongs to editor mode only: learners must never see it.
LEARNER_HIDDEN = ["Show original", "Personal note", "shared ChatGPT conversation", "ChatGPT study guides",
                  "exactly as shared", "Examples adapted for this site", "Continue in ChatGPT"]


def fidelity(page, slug, original):
    """Return (checked, problems, waiting) for one rendered guide. In the clean view the page
    is also switched to "Show original" so the two views can be compared. In guides with
    adapted examples the clean view must show every replacement instead of its original
    (text, code blocks and program text) and leave out the replaced web images; "Show original"
    must show the shared text."""
    topic = json.loads((ROOT / "content" / "topics" / f"{slug}.json").read_text())
    program, editorial = topic["answer"]["program"], topic["editorial"]
    adapted = editorial.get("adapted") or {}
    ids = set(re.findall(r'"(?:__resolutionId|invocationId|refs)":__dilConstants\["(\d+)"\]', program["code"]))
    conditional = conditional_constants(program["code"])
    text_keys = text_constant_keys(program["code"])
    values = {int(k): norm(v) for k, v in program["constants"].items()
              if k not in ids and int(k) in text_keys and isinstance(v, str) and v.strip()}
    replaced = {int(k): norm(v) for k, v in adapted.get("constants", {}).items() if int(k) in values}
    codes = {k: (norm(topic["answer"]["widgets"][k]["content"]), norm(v)) for k, v in adapted.get("widgets", {}).items()}
    literals = [(norm(json.loads(a)), norm(json.loads(b))) for a, b in adapted.get("literals", [])]

    def code_text():
        return {norm(t) for t in page.eval_on_selector_all(".g-root .g-codeblock pre", "els => els.map(e => e.textContent)")}

    problems = []
    if original:
        full = rendered_text(page)
        shown_code = code_text()
    else:
        clean = rendered_text(page)
        clean_code = code_text()
        hidden = set(editorial["hiddenConstants"])
        shown = [replaced.get(k, v) for k, v in values.items() if k not in hidden]
        for k in sorted(hidden & values.keys()):
            v = values[k]
            # only text long and unique enough to tell whether it is on the page
            if len(v) >= 20 and not any(v in other for other in shown) and v in clean:
                problems.append(f"should be hidden: {v[:110]!r}")
        for k, v in replaced.items():
            if v not in clean and k not in conditional:
                problems.append(f"adapted text missing in the clean view: {v[:110]!r}")
            old = values[k]
            if len(old) >= 20 and not any(old in other for other in shown) and old in clean:
                problems.append(f"replaced text still in the clean view: {old[:110]!r}")
        if adapted:
            lines = page.eval_on_selector_all(".g-root .ed-images", "els => els.map(e => e.dataset.rids || '')")
            leaked = set(" ".join(lines).split()) & set(adapted.get("images", []))
            if leaked:
                problems.append(f"replaced web images offered in the clean view: {sorted(leaked)}")
            if page.eval_on_selector_all(".examples-note:not(.is-original)", "els => els.length") != 1:
                problems.append("the 'Examples adapted for this site' note is missing")
        stubs = page.eval_on_selector_all(".g-root .ed-stub", "els => els.length")
        if stubs != len(editorial["hiddenSections"]):
            problems.append(f"expected {len(editorial['hiddenSections'])} hidden-section stubs, found {stubs}")
        row_stubs = page.eval_on_selector_all(".g-root .ed-row-stub", "els => els.length")
        if row_stubs != len(editorial.get("hiddenRows", [])):
            problems.append(f"expected {len(editorial.get('hiddenRows', []))} hidden-row stubs, found {row_stubs}")
        if editorial["followups"] and "If you want, I can:" in clean:
            problems.append("follow-up suggestions are visible")
        page.click(".view-toggle button:has-text('Show original')")
        page.wait_for_timeout(700)
        full = rendered_text(page)
        shown_code = code_text()
        page.click(".view-toggle button:has-text('Clean view')")
        page.wait_for_timeout(300)
        for k, v in values.items():
            if k not in hidden and k not in replaced and v not in clean and v in full:
                problems.append(f"missing in the clean view only: {v[:110]!r}")
        # code blocks and program text that are on the page without interaction
        for wid, (old, new) in codes.items():
            if old in shown_code and (new not in clean_code or old in clean_code):
                problems.append(f"code block {wid[:8]} does not show its adapted version in the clean view")
        for old, new in literals:
            if old in full and (new not in clean or (len(old) >= 20 and old in clean)):
                problems.append(f"program text not adapted in the clean view: {old[:110]!r}")
    waiting = 0
    for k, v in values.items():
        if v not in full:
            if k in conditional:
                waiting += 1
            else:
                problems.append(f"missing: {v[:110]!r}")
    for wid, (old, new) in codes.items():
        if new in shown_code and old not in shown_code:
            problems.append(f"code block {wid[:8]} shows its adapted version in the original view")
    for old, new in literals:
        if new in full and old not in full:
            problems.append(f"program text shows its adapted version in the original view: {new[:110]!r}")
    if adapted and original and page.eval_on_selector_all(".examples-note.is-original", "els => els.length") != 1:
        problems.append("the 'Original examples, as shared' note is missing")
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
        # Learners never see the "Show original" switch or the hidden-note stubs; the fidelity
        # check compares both views, so it runs in editor mode. Plain runs check the learner's view.
        editor = args.fidelity or args.original
        if editor:
            context.add_init_script("localStorage.setItem('editor-mode', '1')")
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
            if not editor:
                main_text = page.inner_text("#main")
                leaked = [p for p in LEARNER_HIDDEN if p in main_text]
                if leaked:
                    bad_check = True
                    notes.append(f"editor-only wording visible to learners: {leaked}")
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
