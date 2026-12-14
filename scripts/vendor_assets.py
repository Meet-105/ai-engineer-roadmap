"""Download pinned third-party front-end assets into assets/vendor/.

The site has no build step and no runtime CDN dependency: everything the
browser needs is committed. Re-run after changing a version below.

    .venv/bin/python scripts/vendor_assets.py
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / "assets" / "vendor"
CDN = "https://cdn.jsdelivr.net/npm"

PREACT = "preact@11.3.0"
HTM = "htm@3.1.1"
KATEX = "katex@0.19.1"
HLJS = "@highlightjs/cdn-assets@11.12.0"
LUCIDE = "lucide-static@1.91.0"

KATEX_FONTS = [
    "KaTeX_AMS-Regular", "KaTeX_Caligraphic-Bold", "KaTeX_Caligraphic-Regular", "KaTeX_Fraktur-Bold",
    "KaTeX_Fraktur-Regular", "KaTeX_Main-Bold", "KaTeX_Main-BoldItalic", "KaTeX_Main-Italic",
    "KaTeX_Main-Regular", "KaTeX_Math-BoldItalic", "KaTeX_Math-Italic", "KaTeX_SansSerif-Bold",
    "KaTeX_SansSerif-Italic", "KaTeX_SansSerif-Regular", "KaTeX_Script-Regular", "KaTeX_Size1-Regular",
    "KaTeX_Size2-Regular", "KaTeX_Size3-Regular", "KaTeX_Size4-Regular", "KaTeX_Typewriter-Regular",
]

# Icon name used by the UI / GenUI content -> Lucide candidates (first hit wins).
ICONS = {
    # used inside the shared GenUI answers
    "arrow-down": ["arrow-down"], "x-circle": ["circle-x", "x-circle"], "database": ["database"],
    "check-circle-filled": ["circle-check", "check-circle"], "check-circle": ["circle-check", "check-circle"],
    "arrow-down-up": ["arrow-down-up"], "cpu": ["cpu"], "file-text": ["file-text"], "search": ["search"],
    "activity": ["activity"], "message-square": ["message-square"], "workflow": ["workflow"],
    "shield-check": ["shield-check"], "plug": ["plug"], "table": ["table"], "user": ["user"],
    "building-2": ["building-2", "building"], "zap": ["zap"], "brain": ["brain"], "layers": ["layers"],
    "monitor": ["monitor"], "github": ["github", "git-branch"], "code": ["code"], "chart-line": ["chart-line", "line-chart"],
    "file-pdf": ["file-type", "file-text"], "network": ["network"], "thumbs-up": ["thumbs-up"],
    "thumbs-down": ["thumbs-down"], "alert-triangle": ["triangle-alert", "alert-triangle"],
    "loader-circle": ["loader-circle", "loader-2"], "users": ["users"], "alert-circle": ["circle-alert", "alert-circle"],
    "brain-circuit": ["brain-circuit", "brain"], "chart-no-axes-combined": ["chart-no-axes-combined", "bar-chart-3"],
    "cloud": ["cloud"], "server": ["server"], "hard-drive": ["hard-drive"], "wrench": ["wrench"],
    "test-tube": ["test-tube", "test-tube-diagonal", "flask-conical"], "repeat": ["repeat"], "arrow-right": ["arrow-right"],
    "bell": ["bell"], "git-branch": ["git-branch"], "chart-pie": ["chart-pie", "pie-chart"], "plus": ["plus"],
    "bot": ["bot"], "wallet": ["wallet"], "chevron-up": ["chevron-up"],
    # used by the site UI and visualizations
    "book-open": ["book-open"], "sparkles": ["sparkles"], "map": ["map"], "compass": ["compass"], "sun": ["sun"],
    "moon": ["moon"], "external-link": ["external-link", "square-arrow-out-up-right"], "chevron-right": ["chevron-right"],
    "chevron-left": ["chevron-left"], "chevron-down": ["chevron-down"], "arrow-left": ["arrow-left"],
    "arrow-up": ["arrow-up"], "copy": ["copy"], "check": ["check"], "play": ["play"], "pause": ["pause"],
    "step-forward": ["step-forward", "skip-forward"], "step-back": ["step-back", "skip-back"],
    "rotate-ccw": ["rotate-ccw"], "list": ["list"], "menu": ["menu"], "x": ["x"], "info": ["info"],
    "lightbulb": ["lightbulb"], "route": ["route"], "target": ["target"], "message-circle": ["message-circle"],
    "graduation-cap": ["graduation-cap"], "clock": ["clock"], "image": ["image"], "link": ["link"],
    "quote": ["quote"], "globe": ["globe"], "waypoints": ["waypoints"], "list-tree": ["list-tree"],
    "mouse-pointer-click": ["mouse-pointer-click"], "flag": ["flag"], "sliders-horizontal": ["sliders-horizontal"],
    "shuffle": ["shuffle"], "timer": ["timer"], "gauge": ["gauge"], "dollar-sign": ["dollar-sign"],
    "shield": ["shield"], "shield-alert": ["shield-alert"], "lock": ["lock"], "key-round": ["key-round", "key"],
    "eye": ["eye"], "eye-off": ["eye-off"], "filter": ["filter", "funnel"], "inbox": ["inbox"], "send": ["send"],
    "refresh-cw": ["refresh-cw"], "circle": ["circle"], "box": ["box"], "boxes": ["boxes"],
    "container": ["container"], "rocket": ["rocket"], "git-compare": ["git-compare"], "git-merge": ["git-merge"],
    "scale": ["scale"], "split": ["split"], "merge": ["merge"], "file-search": ["file-search"],
    "binary": ["binary"], "hash": ["hash"], "sigma": ["sigma"], "terminal": ["terminal"], "keyboard": ["keyboard"],
    "list-checks": ["list-checks"], "scissors": ["scissors"], "puzzle": ["puzzle"], "radar": ["radar"],
    "history": ["history"], "save": ["save"], "hand": ["hand"], "user-check": ["user-check"],
    "circle-dot": ["circle-dot"], "square-stack": ["square-stack", "layers"], "trending-up": ["trending-up"],
    "trending-down": ["trending-down"], "bug": ["bug"], "ban": ["ban"], "fingerprint": ["fingerprint"],
    "scan-eye": ["scan-eye", "scan"], "file-code": ["file-code"], "package": ["package"], "ship": ["ship"],
    "thermometer": ["thermometer"], "dices": ["dices", "dice-5"], "map-pin": ["map-pin"], "maximize": ["maximize-2", "maximize"],
    "minimize": ["minimize-2", "minimize"], "mail": ["mail"], "calendar": ["calendar"], "star": ["star"],
    "split-square": ["split-square-horizontal", "columns-2"], "archive": ["archive"], "cog": ["cog", "settings"],
}


def get(url: str, attempts: int = 5) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "ai-engineer-roadmap-vendor/1.0"})
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, OSError):
            if attempt == attempts - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise AssertionError("unreachable")


def save(rel: str, data: bytes) -> None:
    path = VENDOR / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    print(f"  {rel:<48} {len(data):>8} bytes")


def main() -> int:
    print("preact / htm")
    save("preact/preact.js", get(f"{CDN}/{PREACT}/dist/preact.mjs"))
    hooks = get(f"{CDN}/{PREACT}/hooks/dist/hooks.mjs").decode()
    hooks = re.sub(r"""from\s*["']preact["']""", 'from"./preact.js"', hooks)
    save("preact/hooks.js", hooks.encode())
    save("preact/LICENSE", get(f"{CDN}/{PREACT}/LICENSE"))
    save("htm/htm.js", get(f"{CDN}/{HTM}/dist/htm.module.js"))
    save("htm/LICENSE", get(f"{CDN}/{HTM}/LICENSE"))

    print("katex")
    save("katex/katex.min.js", get(f"{CDN}/{KATEX}/dist/katex.min.js"))
    save("katex/katex.min.css", get(f"{CDN}/{KATEX}/dist/katex.min.css"))
    save("katex/LICENSE", get(f"{CDN}/{KATEX}/LICENSE"))
    for font in KATEX_FONTS:
        save(f"katex/fonts/{font}.woff2", get(f"{CDN}/{KATEX}/dist/fonts/{font}.woff2"))

    print("highlight.js")
    save("highlight/highlight.min.js", get(f"{CDN}/{HLJS}/es/highlight.min.js"))
    for lang in ("dockerfile", "http"):
        save(f"highlight/languages/{lang}.min.js", get(f"{CDN}/{HLJS}/es/languages/{lang}.min.js"))
    save("highlight/LICENSE", get(f"{CDN}/{HLJS}/LICENSE"))

    print("lucide icons")
    icons, missing = {}, []
    for name, candidates in ICONS.items():
        for cand in candidates:
            try:
                svg = get(f"{CDN}/{LUCIDE}/icons/{cand}.svg").decode()
            except urllib.error.HTTPError:
                continue
            inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
            icons[name] = re.sub(r"\s+", " ", inner).strip()
            break
        else:
            missing.append(name)
    module = (
        "// Generated by scripts/vendor_assets.py from " + LUCIDE + " (ISC licence, see LICENSE).\n"
        "export const ICONS = " + json.dumps(icons, indent=0, sort_keys=True) + ";\n"
    )
    save("lucide/icons.js", module.encode())
    save("lucide/LICENSE", get(f"{CDN}/{LUCIDE}/LICENSE"))
    if missing:
        print("  missing icons (will use a fallback glyph):", ", ".join(missing))
    return 0


if __name__ == "__main__":
    sys.exit(main())
