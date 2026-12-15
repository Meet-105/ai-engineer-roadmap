"""Build the static site content from the raw share payloads.

Reads data/raw/<slug>.json (written by fetch_conversations.py) and writes:
  content/topics/<slug>.json  the visible conversation (prompt, GenUI program + text
                              constants, resolved code blocks/charts/images/citations)
                              plus the editorial data for the clean reading view
  content/index.json          manifest: phases, topics, normalized outlines, stats,
                              topic relations and the concept graph
  content/search.json         plain-text search index grouped by section
  content/glossary.json       glossary terms with definitions quoted from their home sections

Two kinds of change are made to the shared text. Example names that identified the person
who asked the questions are replaced in the published JSON (rules in check_names.py);
before anything is written the generated content is checked for those names, and after
writing, the whole deploy set (including the hand-written assets) is scanned again. And in
ten guides the clean reading view shows everyday examples instead of the original
enterprise-security ones ("adapted" in scripts/editorial.json, written by
scripts/apply_examples.py from example-adaptation-exact.md): content/topics keeps the shared
text next to the replacements, and every replacement must cover a whole block that is
exactly its original, or the build stops. The clean view also hides the reviewed items in
scripts/editorial.json. The search index, outline and glossary quotes follow the clean
view; the site's "Show original" toggle brings back the text as shared.

Run inside the project virtual environment:
    .venv/bin/python scripts/build_content.py [--review]
"""
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

from check_names import RULES as NAME_RULES, Report as NameReport, find_names, scan as scan_names

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_DIR = ROOT / "content"
SCRIPTS = ROOT / "scripts"
TOPICS = json.loads((SCRIPTS / "topics.json").read_text())
ROADMAP = json.loads((SCRIPTS / "roadmap.json").read_text())
EDITORIAL = json.loads((SCRIPTS / "editorial.json").read_text())
GLOSSARY = json.loads((SCRIPTS / "glossary.json").read_text())
REVIEW = "--review" in sys.argv
REVIEW_GLOSSARY = "--review-glossary" in sys.argv

TITLE_LEVEL = {"2xl": 1, "xl": 1, "lg": 2, "md": 3, "sm": 4, "xs": 5}
KNOWN_COMPONENTS = {"Link", "AsyncImage", "AsyncImageGroup", "Entity", "Cite", "MemoryCite"}
FOLLOWUP_INTRO = "If you want, I can:"

# Identifiers a rendering program must never reach. The browser runtime also
# shadows these names; this check makes a suspicious payload fail the build.
DENY_IDENTIFIERS = re.compile(
    r"(?<![\w$.])(window|document|globalThis|self|top|parent|frames|opener|fetch|XMLHttpRequest|"
    r"WebSocket|EventSource|Worker|SharedWorker|eval|Function|import|require|localStorage|"
    r"sessionStorage|indexedDB|caches|navigator|location|history|setTimeout|setInterval|"
    r"requestAnimationFrame|postMessage|Reflect|Proxy|WebAssembly)(?![\w$])"
)
DENY_PROPERTIES = re.compile(r"\.\s*(constructor|__proto__|prototype|__defineGetter__|__defineSetter__)\b|\[\s*[\"'`](constructor|__proto__|prototype)")

NUM_RX = re.compile(r"^(\d+)[.)]\s")
SUB_RX = re.compile(r"^\d+\.\d+\.?\s")
SUBSUB_RX = re.compile(r"^\d+\.\d+\.\d+")
PART_RX = re.compile(r"^Part\s+\d+\b", re.I)

# Closing sections every guide ends with, gathered into the end-of-topic block.
CLOSING = [
    ("check", re.compile(r"interview|test your understanding|knowledge check|questions you should", re.I)),
    ("takeaways", re.compile(r"remember|cheat sheet|final (advice|takeaway|mental model)|important differences|what should an ai engineer (understand|know)", re.I)),
    ("deeper", re.compile(r"resources|reference|recommend|learn next|learning (order|roadmap|path|priorities|sequence)|practical (exercises|implementation)|hands-on|practically|what should you learn|what you should be able to implement|checklist|implementation roadmap|prioriti", re.I)),
    ("together", re.compile(r"\bhow (all|everything|these)\b.*\b(together|connect|fit)", re.I)),
]

CONST_RX = re.compile(r'__dilConstants\["(\d+)"\]')
PROP_KEY_RX = re.compile(r'"?([\w$]+)"?\s*:\s*$')
TRANSPARENT = ("fragment", "root")


def slugify(text: str) -> str:
    """Must stay identical to slugify() in assets/js/lib/util.js."""
    t = unicodedata.normalize("NFKD", text)
    t = "".join(ch for ch in t if not unicodedata.combining(ch)).lower()
    t = re.sub(r"[^a-z0-9\s-]", "", t)
    t = re.sub(r"[\s-]+", "-", t).strip("-")
    return t[:80] or "section"


def skip_string(code: str, i: int) -> int:
    """Return the index just past the string/template literal starting at i."""
    quote = code[i]
    j = i + 1
    n = len(code)
    while j < n:
        c = code[j]
        if c == "\\":
            j += 2
            continue
        if quote == "`" and code.startswith("${", j):
            depth, j = 1, j + 2
            while j < n and depth:
                if code[j] in "\"'`":
                    j = skip_string(code, j)
                    continue
                depth += {"{": 1, "}": -1}.get(code[j], 0)
                j += 1
            continue
        if c == quote:
            return j + 1
        j += 1
    return n


def strip_literals(code: str) -> str:
    out, i, n = [], 0, len(code)
    while i < n:
        c = code[i]
        if c in "\"'`":
            j = skip_string(code, i)
            if c == "`":
                # keep template expressions so they are still validated
                out.append(" ".join(re.findall(r"\$\{(.*?)\}", code[i:j], re.S)))
            else:
                out.append('""')
            i = j
        else:
            out.append(c)
            i += 1
    return "".join(out)


def validate_program(slug: str, code: str) -> None:
    stripped = strip_literals(code)
    bad = sorted({m.group(1) for m in DENY_IDENTIFIERS.finditer(stripped)})
    bad += sorted({(m.group(1) or m.group(2)) for m in DENY_PROPERTIES.finditer(stripped)})
    if bad:
        raise SystemExit(f"[{slug}] refusing to publish rendering program: uses {bad}")
    used = set(re.findall(r"__dil\.jsx\(([A-Z][\w$]*)[,)]", stripped))
    unknown = used - KNOWN_COMPONENTS
    if unknown:
        raise SystemExit(f"[{slug}] program uses unknown components {sorted(unknown)}; add them to the renderer")


class Anonymizer:
    """Replaces the original example names (check_names.RULES) in generated text and counts
    replacements per guide. Image titles from web search (component state) are not passed
    through it; check_names.EXCEPTIONS lists the one reviewed match there."""

    def __init__(self):
        self.counts = defaultdict(int)

    def text(self, value, slug):
        if not isinstance(value, str) or not value:
            return value
        hits = find_names(value)
        if not hits:
            return value
        out, last = [], 0
        for start, end, rule in hits:
            out += [value[last:start], rule["replacement"]]
            last = end
            self.counts[(rule["id"], slug)] += 1
        return "".join(out) + value[last:]

    def walk(self, obj, slug):
        if isinstance(obj, str):
            return self.text(obj, slug)
        if isinstance(obj, list):
            return [self.walk(v, slug) for v in obj]
        if isinstance(obj, dict):
            return {k: self.walk(v, slug) for k, v in obj.items()}
        return obj

    def topics(self):
        return {slug for (_, slug), n in self.counts.items() if n}

    def verify(self):
        for rule in NAME_RULES:
            found = {slug: n for (rid, slug), n in self.counts.items() if rid == rule["id"] and n}
            if found != rule["expected"]:
                raise SystemExit(f"name rule {rule['id']} ({rule['replacement']!r}) matched {found}, expected {rule['expected']}")


def match_brace(code: str, i: int) -> int:
    depth, n = 0, len(code)
    while i < n:
        c = code[i]
        if c in "\"'`":
            i = skip_string(code, i)
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return n


def parse_elements(code: str) -> list:
    """Parse every __dil.jsx(...) call of a program into a list in code order:
    {kind, parent, children, props: (start, end) | None, consts: [(index, prop_key | None, pos)]}.
    prop_key is None for constants passed as children (rendered text)."""
    els, stack, i, n = [], [], 0, len(code)
    jsx = "__dil.jsx("
    while i < n:
        c = code[i]
        if code.startswith("__dilConstants[", i):
            m = CONST_RX.match(code, i)
            owner = next((e for e in reversed(stack) if e is not None), None)
            if owner is not None:
                e = els[owner]
                span = e["props"]
                key = None
                if span and span[0] <= i < span[1]:
                    km = PROP_KEY_RX.search(code[span[0]:i])
                    key = km.group(1) if km else "?"
                e["consts"].append((int(m.group(1)), key, i))
            i = m.end()
            continue
        if c in "\"'`":
            i = skip_string(code, i)
            continue
        if code.startswith(jsx, i):
            j = i + len(jsx)
            k = None
            if code.startswith("__dil.Fragment", j):
                kind, k = "fragment", j + len("__dil.Fragment")
            elif code.startswith("()=>", j):
                kind = "root"
            elif code[j] == '"':
                end = code.index('"', j + 1)
                kind, k = code[j + 1:end], end + 1
            else:
                kind = re.match(r"[\w$.]+", code[j:]).group(0)
                k = j + len(kind)
            props = None
            if k is not None and code[k] == ",":
                p = k + 1
                if code.startswith("null", p):
                    props = (p, p + 4)
                elif code[p] == "{":
                    props = (p, match_brace(code, p))
            parent = next((e for e in reversed(stack) if e is not None), None)
            els.append({"kind": kind, "start": i, "end": None, "parent": parent, "props": props, "consts": [], "children": []})
            if parent is not None:
                els[parent]["children"].append(len(els) - 1)
            stack.append(len(els) - 1)
            i = j
            continue
        if c == "(":
            stack.append(None)
        elif c == ")" and stack:
            e = stack.pop()
            if e is not None:
                els[e]["end"] = i + 1
        i += 1
    if any(e["end"] is None for e in els):
        raise SystemExit("could not parse the rendering program")
    return els


def is_top(els: list, i: int) -> bool:
    """True when only fragments / the root component sit between element i and the answer root."""
    p = els[i]["parent"]
    while p is not None:
        if els[p]["kind"] not in TRANSPARENT:
            return False
        p = els[p]["parent"]
    return True


def subtree(els: list, i: int):
    stack = [i]
    while stack:
        j = stack.pop()
        yield j
        stack.extend(reversed(els[j]["children"]))


def text_constants(els: list, i: int) -> list:
    """Indexes of the constants rendered as text inside element i, in reading order."""
    picked = []
    for j in subtree(els, i):
        e = els[j]
        for k, key, pos in e["consts"]:
            if key is None or (key == "value" and e["kind"] == "Entity"):
                picked.append((pos, k))
            elif key == "title" and e["kind"] == "Link":
                if not any(kk is None for jj in subtree(els, j) for _, kk, _ in els[jj]["consts"]):
                    picked.append((pos, k))
    return [k for _, k in sorted(picked)]


def scan_titles(els: list, code: str, constants: dict) -> list:
    """Title elements whose text is a single constant, in render order. Ids use the
    same slug + de-duplication scheme as the browser runtime."""
    titles = []
    for i, e in enumerate(els):
        if e["kind"] != "title":
            continue
        child = [k for k, key, _ in e["consts"] if key is None]
        if len(child) != 1 or e["children"] or not isinstance(constants.get(str(child[0])), str):
            continue
        size = "md"
        if e["props"] and code[e["props"][0]] == "{":
            m = re.search(r'"?size"?\s*:\s*"(\w+)"', code[e["props"][0]:e["props"][1]])
            size = m.group(1) if m else "md"
        titles.append({
            "text": constants[str(child[0])],
            "size": size,
            "level": TITLE_LEVEL.get(size, 3),
            "top": is_top(els, i),
            "constant": child[0],
            "element": i,
        })
    seen = {}
    for t in titles:
        base = slugify(t["text"])
        seen[base] = seen.get(base, 0) + 1
        t["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"
    return titles


def normalize_outline(slug: str, tops: list) -> None:
    """Give each top-level heading a consistent kind/level. The shared answers mix title
    sizes for the same rank (e.g. sections 1-8 at one size, 9-12 at another), so the
    rank comes from the numbering: "Part N" > "N." > "N.N" > "N.N.N"; unnumbered
    headings take their rank from where they sit."""
    if not tops or NUM_RX.match(tops[0]["text"]):
        raise SystemExit(f"[{slug}] expected the answer to open with its own title")
    numbered = [i for i, t in enumerate(tops) if NUM_RX.match(t["text"]) or PART_RX.match(t["text"])]
    last_numbered = numbered[-1] if numbered else -1
    seen_section, sub_level = False, None
    for i, t in enumerate(tops):
        text = t["text"]
        t["index"] = i
        if i == 0:
            kind = "doc"
        elif PART_RX.match(text):
            kind, sub_level = "part", None
        elif NUM_RX.match(text):
            kind, seen_section, sub_level = "section", True, None
            t["number"] = NUM_RX.match(text).group(1)
        elif SUBSUB_RX.match(text):
            kind = "subsub"
        elif SUB_RX.match(text):
            kind, sub_level = "sub", t["level"]
        elif not seen_section:
            kind = "section"  # introductory heading before the numbered sections
        elif i > last_numbered and t["level"] <= 2:
            kind = "section"  # closing heading after the numbered sections
        elif sub_level is not None and t["level"] > sub_level:
            kind = "subsub"
        else:
            kind = "sub"
        t["kind"] = kind
        t["nlevel"] = {"doc": 0, "part": 0, "section": 1, "sub": 2, "subsub": 3}[kind]


def section_range(tops: list, start: int) -> list:
    """The heading at index start plus every heading nested under it."""
    level = tops[start]["nlevel"]
    end = start + 1
    while end < len(tops) and tops[end]["nlevel"] > level:
        end += 1
    return tops[start:end]


def collect_sections(els: list, titles: list) -> list:
    """Top-level blocks grouped under the top-level heading they follow."""
    by_element = {t["element"]: t for t in titles if t["top"]}
    sections = [{"title": None, "blocks": []}]
    for i, e in enumerate(els):
        if e["kind"] in TRANSPARENT or not is_top(els, i):
            continue
        if i in by_element:
            sections.append({"title": by_element[i], "blocks": []})
        else:
            sections[-1]["blocks"].append(i)
    if len(sections) - 1 != len(by_element):
        raise SystemExit("top-level headings and blocks are out of sync")
    return sections


def paragraphs(els: list, constants: dict, blocks: list) -> list:
    """Outermost text elements of the given blocks, in reading order:
    [{text, list, kind, group}]. kind is 'list-item', 'table-cell', 'pressable' or 'button'
    for text inside one (list is then True), and group is the element index of the list or
    table row it belongs to."""
    out = []
    for b in blocks:
        for j in subtree(els, b):
            if els[j]["kind"] != "text":
                continue
            p, nested, kind, group = els[j]["parent"], False, None, None
            while p is not None:
                k = els[p]["kind"]
                if k == "text":
                    nested = True
                    break
                if kind is None and k in ("list-item", "table-cell", "pressable", "button"):
                    kind = k
                if group is None and ((kind == "list-item" and k == "list") or (kind == "table-cell" and k == "table-row")):
                    group = p
                p = els[p]["parent"]
            if nested:
                continue
            text = "".join(v for v in (constants.get(str(k)) for k in text_constants(els, j)) if isinstance(v, str))
            if text.strip():
                out.append({"text": text, "list": kind is not None, "kind": kind, "group": group})
    return out


LITERAL_RX = re.compile(r'"(?:[^"\\]|\\.)*"')


def adapt(slug: str, code: str, constants: dict, widgets: dict, components: dict, items: list):
    """Check one guide's adapted examples (scripts/editorial.json "adapted", written by
    scripts/apply_examples.py) against the shared text: every entry must replace a whole
    block that is exactly its original. Returns the constants as the clean view shows them and
    the replacements the browser swaps in there ("Show original" keeps the shared text)."""
    view, texts, codes, literals, images = dict(constants), {}, {}, [], []
    adapted_code = code
    for item in items:
        kind, label = item["kind"], f"[{slug}] adapted {item['kind']} ({item.get('where', '')})"
        if kind == "text":
            for k in item["constants"]:
                if constants.get(str(k)) != item["original"]:
                    raise SystemExit(f"{label}: constant {k} is not the original {item['original'][:60]!r}")
                if k in texts:
                    raise SystemExit(f"{label}: constant {k} is replaced twice")
                texts[k] = view[str(k)] = item["text"]
        elif kind == "code":
            w = widgets.get(item["block"])
            if not w or w.get("type") != "code_block" or w.get("content") != item["original"]:
                raise SystemExit(f"{label}: code block {item['block']} is not the original")
            if item["block"] in codes:
                raise SystemExit(f"{label}: code block {item['block']} is replaced twice")
            codes[item["block"]] = item["text"]
        elif kind == "program":
            original, text = item["original"], item["text"]
            if not (LITERAL_RX.fullmatch(original) and LITERAL_RX.fullmatch(text)):
                raise SystemExit(f"{label}: program text must be one double-quoted string literal")
            if adapted_code.count(original) != item["count"]:
                raise SystemExit(f"{label}: {original[:60]!r} occurs {adapted_code.count(original)}×, expected {item['count']}×")
            adapted_code = adapted_code.replace(original, text)
            literals.append([original, text])
        elif kind == "image":
            if not ((components.get(item["image"]) or {}).get("state") or {}).get("images"):
                raise SystemExit(f"{label}: {item['image']} is not a web image of this guide")
            images.append(item["image"])
        else:
            raise SystemExit(f"{label}: unknown kind")
    if adapted_code != code:
        if strip_literals(adapted_code) != strip_literals(code):
            raise SystemExit(f"[{slug}] adapted program text changes more than string literals")
        validate_program(slug, adapted_code)
    data = {"constants": {str(k): v for k, v in sorted(texts.items())}, "widgets": codes, "literals": literals, "images": images}
    return view, (data if items else None), set(texts)


def visible_conversation(payload: dict) -> dict:
    prompt, answer, recap, thoughts = None, None, None, []
    for node in payload["linear_conversation"]:
        msg = node.get("message")
        if not msg:
            continue
        meta = msg.get("metadata") or {}
        if meta.get("is_visually_hidden_from_conversation"):
            continue
        role, ctype = msg["author"]["role"], msg["content"]["content_type"]
        if role == "user" and ctype == "text":
            if prompt is not None:
                raise SystemExit("expected a single user message per share")
            prompt = "".join(p for p in msg["content"]["parts"] if isinstance(p, str))
        elif role == "assistant" and ctype == "thoughts":
            thoughts += [{"summary": t.get("summary", ""), "content": t.get("content", "")}
                         for t in msg["content"].get("thoughts", [])]
        elif role == "assistant" and ctype == "reasoning_recap":
            recap = msg["content"].get("content")
        elif role == "assistant" and ctype == "text" and msg.get("recipient") == "all" and meta.get("model_dil_v2"):
            if answer is not None:
                raise SystemExit("expected a single visible answer per share")
            answer = msg
    if prompt is None or answer is None:
        raise SystemExit("could not find prompt and answer")
    return {"prompt": prompt, "answer": answer, "recap": recap, "thoughts": thoughts}


def resolve_widgets(slug: str, program: dict, refs: list) -> dict:
    widgets = {}
    for invocation_id, info in (program.get("clientDefinedWidgets") or {}).items():
        ref = refs[info["refIndex"]]
        if ref.get("type") != "client_defined_widget":
            raise SystemExit(f"[{slug}] widget {invocation_id} does not point at a client widget")
        data = ref["data"]
        if data.get("widget_type") == "code_block":
            widgets[invocation_id] = {"type": "code_block", "language": data.get("language"), "content": data["content"]}
        elif data.get("widget_type") == "charts_widget_v2":
            widgets[invocation_id] = {"type": "chart", "spec": data["content"]}
        else:
            widgets[invocation_id] = {"type": data.get("widget_type"), "data": data}
    used = re.findall(r'"invocationId":__dilConstants\["(\d+)"\]', program["code"])
    missing = [program["constants"][k] for k in used if program["constants"][k] not in widgets]
    if missing:
        raise SystemExit(f"[{slug}] unresolved widgets: {missing}")
    return widgets


def prompt_topics(prompt: str) -> list:
    after = re.split(r"Study:", prompt, maxsplit=1)
    if len(after) < 2:
        return []
    items = []
    for line in after[1].splitlines():
        line = line.strip()
        m = re.match(r"^\\?-\s*(.+?)\s*\\?$", line)
        if m:
            items.append(m.group(1).rstrip(".").strip())
        elif items and line and not line.startswith("\\"):
            break
    return items


STOP = {"and", "the", "of", "a", "an", "vs", "in", "to", "for", "with", "what", "is", "are", "how", "first", "understand"}


def keywords(text: str) -> set:
    return {w[:-1] if len(w) > 4 and w.endswith("s") else w for w in re.findall(r"[a-z0-9@]+", text.lower())} - STOP


def map_chips(slug: str, chips: list, tops: list) -> list:
    """Point each prompt topic at the section that teaches it."""
    overrides = ROADMAP.get("chipSections", {}).get(slug, {})
    by_id = {t["id"]: t for t in tops}
    out = []
    for chip in chips:
        if chip in overrides:
            if overrides[chip] not in by_id:
                raise SystemExit(f"[{slug}] chip override {chip!r} -> unknown section {overrides[chip]!r}")
            out.append({"text": chip, "section": overrides[chip]})
            continue
        want, best = keywords(chip), None
        for t in tops:
            if t["kind"] not in ("section", "sub") or t.get("hidden"):
                continue
            score = len(want & keywords(t["text"])) / max(1, len(want))
            rank = (score, t["kind"] == "section", -t["index"])
            if score and (best is None or rank > best[0]):
                best = (rank, t)
        out.append({"text": chip, "section": best[1]["id"] if best and best[0][0] >= 0.5 else None})
    return out


def classify_closing(tops: list) -> dict:
    sections = [t for t in tops if t["kind"] in ("section", "part") and not t.get("hidden")]
    closing = {name: [] for name, _ in CLOSING}
    for t in sections[len(sections) // 2:]:
        for name, rx in CLOSING:
            if rx.search(t["text"]):
                closing[name].append(t["id"])
                break
    return closing


def trim_sentences(text: str, limit: int = 320) -> tuple:
    """Whole sentences from the start of text, up to about `limit` characters."""
    text = text.strip()
    if len(text) <= limit:
        return text, False
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"“(])", text)
    out = sentences[0]
    for s in sentences[1:]:
        if len(out) + 1 + len(s) > limit:
            break
        out += " " + s
    return out, out != text


def definition_parts(term: str, pool: list, start: int, join: int, with_list: bool) -> list:
    """Quote `join` consecutive paragraphs from pool[start]: ["text", ..., ["item", ...]].
    A lead-in ending in ':' either runs on into the next quoted paragraph ("In simple
    language: ...") or, with with_list, brings the list it introduces. Fails rather than
    leave a lead-in dangling or cut a list or table apart."""
    parts, i, taken = [], start, 0
    while taken < join:
        if i >= len(pool):
            raise SystemExit(f"glossary term {term!r}: 'join' runs past the end of the section")
        p = pool[i]
        if p["list"]:
            raise SystemExit(f"glossary term {term!r}: the quote would start inside a list or table: {p['text'][:60]!r}")
        parts.append(p["text"].strip())
        taken += 1
        i += 1
        if not p["text"].rstrip().endswith(":"):
            continue
        if i < len(pool) and pool[i]["kind"] == "list-item":
            if not with_list:
                raise SystemExit(f"glossary term {term!r}: {p['text'][:40]!r} introduces a list; set withList")
            group, items = pool[i]["group"], []
            while i < len(pool) and pool[i]["kind"] == "list-item" and pool[i]["group"] == group:
                items.append(pool[i]["text"].strip())
                i += 1
            parts.append(items)
        elif taken >= join:
            raise SystemExit(f"glossary term {term!r}: the quote would end on the lead-in {p['text'][:40]!r}")
    return parts


def row_definition(term: str, pool: list, label: str) -> list:
    """The cell after `label` in a table row, e.g. a guide's own summary table."""
    for n, p in enumerate(pool):
        if p["kind"] == "table-cell" and p["text"].strip().lower() == label.lower():
            rest = [q["text"].strip() for q in pool[n + 1:] if q["kind"] == "table-cell" and q["group"] == p["group"]]
            if rest:
                return [rest[0]]
    raise SystemExit(f"glossary term {term!r}: no table row labelled {label!r}")


def trim_parts(parts: list, limit: int) -> tuple:
    """Keep whole sentences (and whole lists) up to about `limit` characters."""
    out, used = [], 0
    for part in parts:
        size = sum(len(x) + 2 for x in part) if isinstance(part, list) else len(part) + 1
        if isinstance(part, list) or used + size <= limit or not out:
            out.append(part)
            used += size
            continue
        text, cut = trim_sentences(part, max(0, limit - used))
        if text and len(text) < len(part) and used + len(text) <= limit + 40:
            out.append(text)
        return out, True
    return out, False


def plain(parts: list) -> str:
    """Plain-text form of a definition (search index); list items are separated by ' · '."""
    return " ".join(" · ".join(x) if isinstance(x, list) else x for x in parts)


def build() -> None:
    (OUT_DIR / "topics").mkdir(parents=True, exist_ok=True)
    order_of = {t["slug"]: i for i, t in enumerate(TOPICS, start=1)}
    for rel in ROADMAP["relations"]:
        if order_of[rel["from"]] >= order_of[rel["to"]]:
            raise SystemExit(f"relation {rel['from']} -> {rel['to']} points backwards in the learning order")

    concepts = [dict(c, rx=re.compile(c["pattern"], 0 if c.get("caseSensitive") else re.I)) for c in ROADMAP["concepts"]]
    concept_hits = {c["id"]: {} for c in concepts}
    anonymizer = Anonymizer()
    manifest_topics, search_docs, topic_docs = [], [], {}
    outlines, section_paras, visible_text = {}, {}, {}
    hidden_sections = defaultdict(list)
    for item in EDITORIAL["hiddenSections"]:
        hidden_sections[item["slug"]].append(item)
    asides = defaultdict(list)
    for item in EDITORIAL["hiddenAsides"]:
        asides[item["slug"]].append(item)
    hidden_rows = defaultdict(list)
    for item in EDITORIAL.get("hiddenRows", []):
        hidden_rows[item["slug"]].append(item)
    image_keep = defaultdict(list)
    for item in EDITORIAL["imageKeep"]:
        image_keep[item["slug"]].append(item)
    adapted_cfg = EDITORIAL.get("adapted") or {}
    adapted_items = defaultdict(list)
    for item in adapted_cfg.get("blocks", []):
        adapted_items[item["slug"]].append(item)
    adapted_notes = adapted_cfg.get("notes", {})
    for slug in adapted_notes:
        if slug not in adapted_items:
            print(f"note: {slug} has an 'About the examples' note but no adapted blocks yet; the note is not shown")

    for order, topic in enumerate(TOPICS, start=1):
        slug = topic["slug"]
        payload = json.loads((RAW_DIR / f"{slug}.json").read_text())
        convo = visible_conversation(payload)
        msg = convo["answer"]
        meta = msg["metadata"]
        program = meta["model_dil_v2"]
        code = program["code"]
        validate_program(slug, code)
        widgets = anonymizer.walk(resolve_widgets(slug, program, meta.get("content_references") or []), slug)
        op = (program.get("appData") or {}).get("opGenui") or {}
        components = {rid: {"componentName": r.get("componentName"), "status": r.get("status"), "state": r.get("state")}
                      for rid, r in (op.get("componentResults") or {}).items()}
        constants = {k: anonymizer.text(v, slug) for k, v in program["constants"].items()}
        fallback = anonymizer.text(program.get("fallbackMarkdown"), slug)
        # the clean view's text: shared constants with the reviewed example replacements
        view, adapted, adapted_keys = adapt(slug, code, constants, widgets, components, adapted_items[slug])
        if adapted:
            if slug not in adapted_notes:
                raise SystemExit(f"[{slug}] adapted guides need an 'About the examples' note in editorial.json adapted.notes")
            adapted["note"] = adapted_notes[slug]

        els = parse_elements(code)
        titles = scan_titles(els, code, view)
        for t in titles:
            if t["constant"] in adapted_keys:
                t["original"] = constants[str(t["constant"])]
        tops = [t for t in titles if t["top"]]
        normalize_outline(slug, tops)
        sections = collect_sections(els, titles)

        # --- editorial layer: what the clean reading view hides ------------------
        hidden_consts = set()
        doc = tops[0]
        hidden_consts.add(doc["constant"])
        stubs = []
        for item in hidden_sections[slug]:
            start = next((t for t in tops if t["id"] == item["section"]), None)
            if not start or start["text"] != item["heading"] or start["kind"] not in ("section", "sub"):
                raise SystemExit(f"[{slug}] hidden section {item['section']!r} not found as a section heading")
            for t in section_range(tops, start["index"]):
                t["hidden"] = True
            stubs.append({"id": start["id"], "number": start.get("number"), "heading": start["text"]})
        aside_texts = []
        for item in asides[slug]:
            keys = [int(k) for k, v in constants.items() if v == item["text"]]
            owners = [(i, e) for i, e in enumerate(els) for k, key, _ in e["consts"] if keys and k == keys[0] and key is None]
            if len(keys) != 1 or len(owners) != 1:
                raise SystemExit(f"[{slug}] hidden aside must match exactly one rendered constant: {item['text'][:60]!r}")
            i, e = owners[0]
            # a paragraph may open with a bold or italic run; the aside is then the whole paragraph
            while e["kind"] in ("bold", "italic") and e["parent"] is not None and els[e["parent"]]["kind"] == "text" \
                    and text_constants(els, e["parent"])[0] == keys[0]:
                i = e["parent"]
                e = els[i]
            if e["kind"] != "text" or text_constants(els, i)[0] != keys[0]:
                raise SystemExit(f"[{slug}] hidden aside must start its own paragraph: {item['text'][:60]!r}")
            hidden_consts.update(text_constants(els, i))
            aside_texts.append(item["text"])
            if REVIEW:
                parent = els[e["parent"]]["kind"] if e["parent"] is not None else None
                print(f"   aside [{slug}] in <{parent}> consts={text_constants(els, i)}: {item['text'][:70]}")
        # A hidden table row keeps its first cell (usually a step number), so numbering stays honest.
        row_keys = []
        for item in hidden_rows[slug]:
            matches = []
            for i, e in enumerate(els):
                if e["kind"] != "table-row":
                    continue
                cells = [j for j, c in enumerate(els) if c["parent"] == i and c["kind"] == "table-cell"]
                texts = ["".join(constants[str(k)] for k in text_constants(els, j)) for j in cells]
                if texts == item["cells"]:
                    matches.append(cells)
            if len(matches) != 1 or len(matches[0]) < 2:
                raise SystemExit(f"[{slug}] hidden row must match exactly one table row of two or more cells: {item['cells']!r}")
            for j in matches[0][1:]:
                hidden_consts.update(text_constants(els, j))
            row_keys.append(item["cells"])
        followups = code.count(f'__dil.jsx("text",null,{json.dumps(FOLLOWUP_INTRO)})')
        if followups > 1:
            raise SystemExit(f"[{slug}] expected at most one follow-up block")
        keep = []
        for item in image_keep[slug]:
            comp = components.get(item["id"])
            images = ((comp or {}).get("state") or {}).get("images") or []
            if not comp or comp["componentName"] != "AsyncImage" or not images or images[0].get("title") != item["title"]:
                raise SystemExit(f"[{slug}] image keep-list entry {item['id']} ({item['title']!r}) does not match")
            keep.append(item["id"])

        hidden_ids = {t["id"] for t in tops if t.get("hidden")}
        section_of = {}
        visible_sections, paras = [], {}
        words = 0
        for sec in sections:
            t = sec["title"]
            sid = t["id"] if t else None
            hidden = sid in hidden_ids
            texts = []
            for b in sec["blocks"]:
                for k in text_constants(els, b):
                    section_of[k] = sid
                    if hidden:
                        hidden_consts.add(k)
                    if k in hidden_consts or not isinstance(view[str(k)], str):
                        continue
                    texts.append(view[str(k)])
            if t and hidden:
                hidden_consts.add(t["constant"])
                continue
            for value in texts:
                words += len(re.findall(r"[\w'’-]+", value))
            paras[sid] = [p for p in paragraphs(els, view, sec["blocks"]) if p["text"] not in aside_texts]
            is_doc = t is doc
            visible_sections.append({"id": None if is_doc or not t else sid, "title": None if is_doc or not t else t["text"], "text": texts})
        if adapted_keys & hidden_consts:
            raise SystemExit(f"[{slug}] adapted constants {sorted(adapted_keys & hidden_consts)} are hidden in the clean view; adapt or hide, not both")
        section_paras[slug] = paras
        visible_text[slug] = visible_sections

        for sec in visible_sections:
            for value in sec["text"]:
                for c in concepts:
                    n = len(c["rx"].findall(value))
                    if not n:
                        continue
                    hit = concept_hits[c["id"]].setdefault(slug, {"count": 0, "sections": {}})
                    hit["count"] += n
                    if sec["id"]:
                        s = hit["sections"].setdefault(sec["id"], {"text": sec["title"], "count": 0})
                        s["count"] += n

        stats = {
            "words": words,
            "readMinutes": max(1, round(words / 230)),
            "sections": sum(1 for t in tops if t["kind"] == "section" and not t.get("hidden")),
            "codeBlocks": sum(1 for w in widgets.values() if w["type"] == "code_block"),
            "charts": sum(1 for w in widgets.values() if w["type"] == "chart"),
            "sources": len(re.findall(r"__dil\.jsx\((?:Cite|Link),", code)),
            "interactive": len(re.findall(r"DIL\.useState\(", code)),
        }
        chips = map_chips(slug, prompt_topics(convo["prompt"]), tops)
        outline = []
        for t in titles:
            entry = {"id": t["id"], "text": t["text"], "level": t["level"], "top": t["top"]}
            if t.get("original"):
                entry["original"] = t["original"]  # the heading as shared, for "Show original"
            if t["top"]:
                entry.update({k: t[k] for k in ("kind", "nlevel", "number", "hidden") if k in t})
            outline.append(entry)
        outlines[slug] = {"tops": tops, "by_id": {t["id"]: t for t in tops}, "order": order, "title": topic["title"]}

        topic_docs[slug] = {
            "slug": slug,
            "title": topic["title"],
            "order": order,
            "phase": ROADMAP["topicPhases"][slug],
            "shareUrl": topic["url"],
            "continueUrl": payload.get("continue_conversation_url"),
            "chatTitle": payload.get("title"),
            "model": (payload.get("model") or {}).get("title"),
            "createTime": payload.get("create_time"),
            "prompt": convo["prompt"],
            "answer": {
                "recap": convo["recap"],
                "thoughts": convo["thoughts"],
                "program": {"code": code, "constants": constants},
                "appData": {"opGenui": {"modelDataBindings": op.get("modelDataBindings") or {},
                                        "interactionSurface": op.get("interactionSurface")}},
                "components": components,
                "widgets": widgets,
                "fallbackMarkdown": fallback,
            },
            "editorial": {
                "docTitle": doc["id"],
                "hiddenSections": stubs,
                "asides": aside_texts,
                "hiddenRows": row_keys,
                "followups": followups == 1,
                "imageKeep": keep,
                "hiddenConstants": sorted(hidden_consts),
                "adapted": adapted,
            },
            "crossLinks": {},
        }
        manifest_topics.append({
            "slug": slug,
            "title": topic["title"],
            "order": order,
            "phase": ROADMAP["topicPhases"][slug],
            "chatTitle": payload.get("title"),
            "shareUrl": topic["url"],
            "model": (payload.get("model") or {}).get("title"),
            "createTime": payload.get("create_time"),
            "adapted": bool(adapted),
            "promptTopics": [c["text"] for c in chips],
            "chips": chips,
            "stats": stats,
            "closing": classify_closing(tops),
            "outline": outline,
        })
        search_docs.append({"slug": slug, "sections": [{"id": s["id"], "title": s["title"], "text": " ".join(s["text"])} for s in visible_sections]})
        print(f"built {slug:<45} words={words:<6} sections={stats['sections']:<3} hidden={len(hidden_consts):<4} widgets={len(widgets):<3} followups={followups}"
              + (f" adapted={len(adapted_items[slug])}" if adapted else ""))
        if REVIEW:
            print("   chips:", [(c["text"], c["section"]) for c in chips])
            print("   closing:", manifest_topics[-1]["closing"])

    anonymizer.verify()
    anonymized = anonymizer.topics()
    for slug in anonymized:
        # The public share shows the original names, so it is not linked for these topics.
        topic_docs[slug].update({"shareUrl": None, "continueUrl": None, "anonymized": True})
    for t in manifest_topics:
        if t["slug"] in anonymized:
            t.update({"shareUrl": None, "anonymized": True})

    def resolve(ref: str):
        slug, _, sid = ref.partition("#")
        t = outlines.get(slug, {}).get("by_id", {}).get(sid)
        if not t or t.get("hidden") or t["kind"] == "doc":
            raise SystemExit(f"unknown or hidden section reference {ref!r}")
        return slug, t

    for link in ROADMAP.get("crossLinks", []):
        home_slug, home = resolve(link["home"])
        for also in link["also"]:
            slug, t = resolve(also["at"])
            topic_docs[slug]["crossLinks"].setdefault(t["id"], []).append(
                {"kind": "home", "label": link["label"], "slug": home_slug, "section": home["id"], "heading": home["text"]})
            topic_docs[home_slug]["crossLinks"].setdefault(home["id"], []).append(
                {"kind": "also", "label": link["label"], "slug": slug, "section": t["id"], "heading": t["text"], "note": also.get("note")})

    glossary = []
    for g in GLOSSARY["terms"]:
        slug, t = resolve(g["home"])
        rx = re.compile(g["pattern"], re.I if "i" in g.get("flags", "") else 0)
        if not rx.search(g["term"]) and not g.get("patternMissesTerm"):
            raise SystemExit(f"glossary pattern for {g['term']!r} does not match the term itself")
        source = resolve(g["from"]) if "from" in g else (slug, t)
        if source[0] != slug:
            raise SystemExit(f"glossary term {g['term']!r}: 'from' must be in the guide that teaches it")
        src_tops = outlines[slug]["tops"]
        pool = [p for h in section_range(src_tops, source[1]["index"]) for p in section_paras[slug].get(h["id"], [])]
        candidates = [p for p in pool if not p["list"] and len(p["text"].split()) >= 6 and not p["text"].rstrip().endswith(":")]
        if REVIEW_GLOSSARY:
            print(f"   ? {g['id']}")
            for n, p in enumerate(candidates[:4]):
                print(f"       [{n}] {p['text'][:170]}")
        if "row" in g:
            parts = row_definition(g["term"], pool, g["row"])
        else:
            if "definition" in g:
                candidates = [p for p in pool if not p["list"] and p["text"].startswith(g["definition"])]
            elif g.get("pick"):
                candidates = candidates[g["pick"]:]
            if not candidates:
                raise SystemExit(f"glossary term {g['term']!r}: no definition paragraph in {g.get('from', g['home'])}")
            parts = definition_parts(g["term"], pool, pool.index(candidates[0]), g.get("join", 1), g.get("withList", False))
        parts, truncated = trim_parts(parts, g.get("limit", 320))
        definition = plain(parts)
        used = [s for s in order_of if any(rx.search(v) for sec in visible_text[s] for v in sec["text"])]
        # guides with their own heading about the term explain it themselves: no hover marks there
        taught = [s for s in order_of if s == slug or any(
            h["kind"] != "doc" and not h.get("hidden") and rx.search(h["text"]) for h in outlines[s]["tops"])]
        glossary.append({
            "id": g["id"], "term": g["term"], "pattern": g["pattern"], "flags": g.get("flags", ""),
            "mark": g.get("mark", True), "definition": definition, "truncated": truncated,
            **({"parts": parts} if any(isinstance(x, list) for x in parts) else {}),
            "slug": slug, "section": t["id"], "heading": t["text"], "usedIn": used, "taughtIn": taught,
        })
        if REVIEW:
            print(f"   gloss {g['term']:<28} #{order_of[slug]:<2} {t['text'][:40]:<40} | {definition[:150]}{'…' if truncated else ''}")

    # Words from the made-up example world (Lumo, SkyCast, …): defined by this site, marked only in
    # the clean view of the guides listed, where the adapted examples use them.
    for g in GLOSSARY.get("exampleTerms", []):
        rx = re.compile(g["pattern"], re.I if "i" in g.get("flags", "") else 0)
        if not rx.search(g["term"]):
            raise SystemExit(f"example term pattern for {g['term']!r} does not match the term itself")
        for s in g["guides"]:
            if not topic_docs[s]["editorial"]["adapted"]:
                raise SystemExit(f"example term {g['term']!r}: {s} has no adapted examples")
            if not any(rx.search(v) for sec in visible_text[s] for v in sec["text"]):
                raise SystemExit(f"example term {g['term']!r} does not occur in the adapted text of {s}")
        glossary.append({
            "id": g["id"], "term": g["term"], "pattern": g["pattern"], "flags": g.get("flags", ""), "mark": True,
            "kind": "example", "definition": g["definition"], "usedIn": sorted(g["guides"], key=order_of.get),
        })


    concept_graph = []
    for c in concepts:
        hits = concept_hits[c["id"]]
        # a concept every guide mentions tells the reader nothing about how topics relate
        if not hits or len(hits) == len(TOPICS):
            continue
        concept_graph.append({
            "id": c["id"],
            "label": c["label"],
            "total": sum(h["count"] for h in hits.values()),
            "topics": [
                {
                    "slug": slug,
                    "count": h["count"],
                    "section": (lambda s: {"id": s[0], "text": s[1]["text"]} if s else None)(
                        max(h["sections"].items(), key=lambda kv: kv[1]["count"], default=None)),
                }
                for slug, h in sorted(hits.items(), key=lambda kv: -kv[1]["count"])
            ],
        })

    manifest = {
        "title": "AI Engineer Roadmap 2.0",
        "phases": ROADMAP["phases"],
        "topics": manifest_topics,
        "relations": ROADMAP["relations"],
        "concepts": concept_graph,
    }
    # Nothing is written while generated content still carries an original name.
    names = NameReport()
    for slug, doc in topic_docs.items():
        names.check_document(doc, f"content/topics/{slug}.json")
    names.check_document(manifest, "content/index.json")
    names.check_document(search_docs, "content/search.json")
    names.check_document(glossary, "content/glossary.json")
    if names.findings:
        raise SystemExit("original names left in generated content:\n  " + "\n  ".join(names.findings[:20]))

    dump = lambda data: json.dumps(data, ensure_ascii=False, separators=(",", ":"))  # noqa: E731
    for slug, doc in topic_docs.items():
        (OUT_DIR / "topics" / f"{slug}.json").write_text(dump(doc))
    (OUT_DIR / "index.json").write_text(dump(manifest))
    (OUT_DIR / "search.json").write_text(dump(search_docs))
    (OUT_DIR / "glossary.json").write_text(dump(glossary))

    # The hand-written parts of the site (visual explainers, pages) are published too.
    deployed, _ = scan_names()
    if deployed.findings:
        raise SystemExit("original names in the deploy set:\n  " + "\n  ".join(deployed.findings[:20]))
    examples = sum(1 for g in glossary if g.get("kind") == "example")
    print(f"wrote {len(manifest_topics)} topics, {len(concept_graph)} concepts, {len(glossary) - examples} glossary terms"
          f" + {examples} example terms, {sum(1 for d in topic_docs.values() if d['editorial']['adapted'])} guides with adapted examples;"
          f" anonymized: {sorted(anonymized)}")


if __name__ == "__main__":
    sys.exit(build())
