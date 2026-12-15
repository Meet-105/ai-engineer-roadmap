"""Apply scripts/example-adaptation-exact.md to the site, whole blocks only.

Text, code, program-text and web-image rows become `adapted.blocks` entries in
scripts/editorial.json. content/topics/*.json keeps the shared text: the clean view shows the
replacements and "Show original" the text exactly as shared (scripts/build_content.py checks
every entry again). Visual rows change the site-written explainers in
assets/js/viz/topics/<guide>.js in place; `adapted.visuals` records the result.

Every row must match a whole block, or nothing is written:
  text rows      each listed constant equals the original exactly
  code rows      the one code block whose id starts with the given prefix equals the original
  program text   the string literal occurs as often as stated in the guide's program, and only
                 string literals change
  web images     the resolution id is an image of the guide
  visual rows    the exact string occurs as often as stated, checked in file order against the
                 file as changed by the rows above it
A text block or code block replaced by two rows is an error too.

Run inside the project virtual environment:
    .venv/bin/python scripts/apply_examples.py --check                  # verify every row, write nothing
    .venv/bin/python scripts/apply_examples.py advanced-rag-concepts    # apply guides (slug or topic number)
    .venv/bin/python scripts/apply_examples.py --all
then scripts/build_content.py and scripts/check_site.py --fidelity.
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

from build_content import strip_literals

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
EXACT = SCRIPTS / "example-adaptation-exact.md"
EDITORIAL = SCRIPTS / "editorial.json"
TOPICS = json.loads((SCRIPTS / "topics.json").read_text(encoding="utf-8"))
ORDER = {t["slug"]: i for i, t in enumerate(TOPICS, start=1)}

GROUP_RX = re.compile(r"^## ([AB]\d+)\. ")
SLUG_RX = re.compile(r"^### `([a-z0-9-]+)`\s*$")
VISUAL_RX = re.compile(r"^\*\*(Visual[^*]*)\*\* \(`assets/js/viz/topics/([a-z0-9-]+)\.js`\)\s*$")
CODE_RX = re.compile(r"^\*\*Code block: (.*)\*\* \(block `([0-9a-f]+)`\)\s*$")
CONSTS_RX = re.compile(r"\s*\(constants? ([\d, ]+)\)\s*$")
COUNT_RX = re.compile(r"\s*× (\d+)\s*$")
LITERAL_RX = re.compile(r'"(?:[^"\\]|\\.)*"')


class RowError(Exception):
    pass


def code_span(cell: str, line: int) -> str:
    """Undo the exact file's cell quoting: `x` or `` x `` with | escaped as \\|."""
    if cell.startswith("`` ") and cell.endswith(" ``"):
        inner = cell[3:-3]
    elif len(cell) >= 2 and cell.startswith("`") and cell.endswith("`"):
        inner = cell[1:-1]
    else:
        raise RowError(f"line {line}: expected a code span, got {cell[:60]!r}")
    return inner.replace("\\|", "|")


def split_row(line: str) -> list:
    cells = re.split(r"(?<!\\)\|", line.strip())
    return [c.strip() for c in cells[1:-1]]


def parse(path: Path = EXACT) -> list:
    """Every row of the exact file, in file order."""
    lines = path.read_text(encoding="utf-8").split("\n")
    rows = []
    group = slug = section = None
    where = block = None
    pending = None  # an Original: fence waiting for its Replacement:

    def fence(i):
        """Content of the fenced block that starts at or after line i, and the line after it."""
        while i < len(lines) and not lines[i].startswith("```"):
            if lines[i].strip():
                raise RowError(f"line {i + 1}: expected a fenced block")
            i += 1
        j = i + 1
        while j < len(lines) and lines[j] != "```":
            j += 1
        if j >= len(lines):
            raise RowError(f"line {i + 1}: unclosed fence")
        return "\n".join(lines[i + 1:j]), j + 1

    i = 0
    while i < len(lines):
        line, n = lines[i], i + 1
        if line.startswith("```"):
            if group is not None:
                raise RowError(f"line {n}: fenced block without Original:/Replacement:")
            _, i = fence(i)  # an example outside the row groups
            continue
        if line.startswith("## "):
            m = GROUP_RX.match(line)
            group, slug, section = (m.group(1) if m else None), None, None
        elif group is None:
            pass
        elif SLUG_RX.match(line):
            slug, section = SLUG_RX.match(line).group(1), None
        elif line.startswith("**Guide text**"):
            section = "text"
        elif line.startswith("**Program text**"):
            section = "program"
        elif line.startswith("**Web images**"):
            section = "image"
        elif VISUAL_RX.match(line):
            m = VISUAL_RX.match(line)
            if m.group(2) != slug:
                raise RowError(f"line {n}: visual file {m.group(2)} under guide {slug}")
            section, where = "visual", m.group(1)
        elif CODE_RX.match(line):
            m = CODE_RX.match(line)
            section, where, block = "code", m.group(1), m.group(2)
        elif line.strip() in ("Original:", "Replacement:"):
            if section not in ("code", "visual"):
                raise RowError(f"line {n}: {line.strip()} outside a code or visual block")
            content, i = fence(i + 1)
            if line.strip() == "Original:":
                if pending is not None:
                    raise RowError(f"line {n}: two originals in a row")
                pending = (content, n)
            else:
                if pending is None:
                    raise RowError(f"line {n}: replacement without an original")
                row = {"group": group, "slug": slug, "kind": section, "where": where, "original": pending[0],
                       "text": content, "line": pending[1]}
                if section == "code":
                    row["block"] = block
                else:
                    row["count"] = 1
                rows.append(row)
                pending = None
            continue
        elif line.startswith("|"):
            is_header = i + 1 < len(lines) and re.match(r"^\|(\s*-+\s*\|)+\s*$", lines[i + 1])
            if is_header or re.match(r"^\|(\s*-+\s*\|)+\s*$", line):
                i += 1
                continue
            if section not in ("text", "visual", "program", "image") or slug is None:
                raise RowError(f"line {n}: table row outside a guide's text, visual, program-text or image list")
            cells = split_row(line)
            if len(cells) != 3:
                raise RowError(f"line {n}: expected 3 cells, found {len(cells)}")
            label = cells[0]
            row = {"group": group, "slug": slug, "kind": section, "line": n}
            if section == "image":
                row.update(where=label, image=code_span(cells[1], n), shows=cells[2])
            else:
                row.update(original=code_span(cells[1], n), text=code_span(cells[2], n))
                if section == "text":
                    m = CONSTS_RX.search(label)
                    if not m:
                        raise RowError(f"line {n}: text row without constant numbers")
                    row["constants"] = [int(x) for x in re.findall(r"\d+", m.group(1))]
                    label = label[:m.start()]
                else:
                    m = COUNT_RX.search(label)
                    row["count"] = int(m.group(1)) if m else 1
                    label = label[:m.start()] if m else label
                row["where"] = label
            rows.append(row)
        i += 1
    if pending is not None:
        raise RowError(f"line {pending[1]}: original without a replacement")
    return rows


def load_topic(slug: str) -> dict:
    return json.loads((ROOT / "content" / "topics" / f"{slug}.json").read_text(encoding="utf-8"))


def check_guide(slug: str, rows: list):
    """Validate one guide's rows. Returns (editorial entries, visual result, problems), where the
    visual result is (path, new text, row count) or None when the guide has no visual rows."""
    topic = load_topic(slug)
    answer = topic["answer"]
    constants, widgets = answer["program"]["constants"], answer.get("widgets") or {}
    code, components = answer["program"]["code"], answer.get("components") or {}
    problems, entries, claimed = [], [], {}

    def claim(key, row):
        if key in claimed:
            problems.append(f"line {row['line']}: {key[0]} {key[1]} is also replaced on line {claimed[key]}")
        claimed[key] = row["line"]

    program = code
    for row in rows:
        kind, base = row["kind"], {"slug": slug, "group": row["group"], "kind": row["kind"], "where": row["where"]}
        if kind == "text":
            for k in row["constants"]:
                if constants.get(str(k)) != row["original"]:
                    problems.append(f"line {row['line']}: constant {k} is {str(constants.get(str(k)))[:50]!r}, not the original {row['original'][:50]!r}")
                claim(("constant", k), row)
            entries.append({**base, "constants": row["constants"], "original": row["original"], "text": row["text"]})
        elif kind == "code":
            ids = [k for k in widgets if k.startswith(row["block"])]
            if len(ids) != 1 or widgets[ids[0]].get("type") != "code_block" or widgets[ids[0]].get("content") != row["original"]:
                problems.append(f"line {row['line']}: code block {row['block']} ({len(ids)} matching ids) does not equal the original")
                continue
            claim(("code block", ids[0]), row)
            entries.append({**base, "block": ids[0], "original": row["original"], "text": row["text"]})
        elif kind == "program":
            if not (LITERAL_RX.fullmatch(row["original"]) and LITERAL_RX.fullmatch(row["text"])):
                problems.append(f"line {row['line']}: program text must be one double-quoted string literal")
                continue
            if program.count(row["original"]) != row["count"]:
                problems.append(f"line {row['line']}: program text {row['original'][:50]!r} occurs {program.count(row['original'])}×, expected {row['count']}×")
                continue
            program = program.replace(row["original"], row["text"])
            entries.append({**base, "count": row["count"], "original": row["original"], "text": row["text"]})
        elif kind == "image":
            state = (components.get(row["image"]) or {}).get("state") or {}
            if not state.get("images"):
                problems.append(f"line {row['line']}: {row['image']} is not a web image of this guide")
                continue
            claim(("image", row["image"]), row)
            entries.append({**base, "image": row["image"], "shows": row["shows"]})
    if program != code and strip_literals(program) != strip_literals(code):
        problems.append("program-text rows change more than string literals")

    visual = None
    vrows = [r for r in rows if r["kind"] == "visual"]
    if vrows:
        path = ROOT / "assets" / "js" / "viz" / "topics" / f"{slug}.js"
        text = path.read_text(encoding="utf-8")
        for row in vrows:
            found = text.count(row["original"])
            if found != row["count"]:
                problems.append(f"line {row['line']}: visual string {row['original'][:60]!r} occurs {found}×, expected {row['count']}×")
                continue
            text = text.replace(row["original"], row["text"])
        visual = (path, text, len(vrows))
    return entries, visual, problems


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def dump_editorial(data: dict) -> str:
    """indent=2 like the hand-written file, with table cells and constant lists on one line."""
    def enc(o, key, level):
        pad = "  " * level
        if isinstance(o, dict):
            if not o:
                return "{}"
            items = [f"{pad}  {json.dumps(k, ensure_ascii=False)}: {enc(v, k, level + 1)}" for k, v in o.items()]
            return "{\n" + ",\n".join(items) + f"\n{pad}}}"
        if isinstance(o, list):
            if key in ("cells", "constants"):
                return json.dumps(o, ensure_ascii=False)
            if not o:
                return "[]"
            return "[\n" + ",\n".join(f"{pad}  {enc(v, None, level + 1)}" for v in o) + f"\n{pad}]"
        return json.dumps(o, ensure_ascii=False)
    return enc(data, None, 0) + "\n"


def resolve_slugs(names: list) -> list:
    out = []
    for name in names:
        slug = TOPICS[int(name.lstrip("#")) - 1]["slug"] if name.lstrip("#").isdigit() else name
        if slug not in ORDER:
            raise SystemExit(f"unknown guide {name!r}")
        out.append(slug)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("guides", nargs="*", help="guides to apply: slug or topic number")
    parser.add_argument("--all", action="store_true", help="apply every guide in the exact file")
    parser.add_argument("--check", action="store_true", help="verify every row and report each guide's state; write nothing")
    args = parser.parse_args()
    if not (args.check or args.all or args.guides):
        parser.error("name guides to apply, or use --all or --check")

    try:
        rows = parse()
    except RowError as error:
        print(f"ERR {EXACT.name}: {error}")
        return 1
    by_slug = {}
    for row in rows:
        by_slug.setdefault(row["slug"], []).append(row)
    kinds = {}
    for row in rows:
        kinds[row["kind"]] = kinds.get(row["kind"], 0) + 1
    print(f"{len(rows)} rows in {EXACT.name}: " + ", ".join(f"{n} {k}" for k, n in sorted(kinds.items())))

    editorial = json.loads(EDITORIAL.read_text(encoding="utf-8"))
    adapted = editorial.setdefault("adapted", {})
    blocks = adapted.setdefault("blocks", [])
    visuals = adapted.setdefault("visuals", {})
    targets = sorted(by_slug, key=ORDER.get) if (args.check or args.all) else resolve_slugs(args.guides)
    missing = [s for s in targets if s not in by_slug]
    if missing:
        raise SystemExit(f"no rows for {missing}")

    failed = False
    results = {}
    for slug in targets:
        entries, visual, problems = check_guide(slug, by_slug[slug])
        recorded = [{k: v for k, v in b.items()} for b in blocks if b["slug"] == slug]
        vstate = "no visual rows"
        if visual:
            path, new_text, n = visual
            current = path.read_text(encoding="utf-8")
            if visuals.get(slug, {}).get("sha256") == sha256(current):
                vstate = f"{n} visual rows applied"
                problems = [p for p in problems if "visual string" not in p]
                visual = None
            elif problems and any("visual string" in p for p in problems):
                vstate = "visual rows don't match"
            else:
                vstate = f"{n} visual rows pending"
        state = "applied" if recorded == entries else ("not applied" if not recorded else "applied, but differs from the exact file")
        print(f"{'ERR' if problems else 'ok '} #{ORDER[slug]:<2} {slug}: {len(entries)} text/code/program/image rows {state}; {vstate}")
        for p in problems[:12]:
            print(f"      {p}")
        if len(problems) > 12:
            print(f"      … {len(problems) - 12} more")
        failed |= bool(problems)
        results[slug] = (entries, visual)

    if args.check or failed:
        if failed and not args.check:
            print("nothing written")
        return 1 if failed else 0

    for slug, (entries, visual) in results.items():
        blocks[:] = [b for b in blocks if b["slug"] != slug] + entries
        if visual:
            path, new_text, n = visual
            path.write_text(new_text, encoding="utf-8")
            visuals[slug] = {"file": str(path.relative_to(ROOT)), "rows": n, "sha256": sha256(new_text)}
    blocks.sort(key=lambda b: ORDER[b["slug"]])  # stable: keeps the exact file's order within a guide
    adapted["visuals"] = {s: visuals[s] for s in sorted(visuals, key=ORDER.get)}
    EDITORIAL.write_text(dump_editorial(editorial), encoding="utf-8")
    print(f"applied {len(results)} guide(s); {EDITORIAL.relative_to(ROOT)} now lists {len(blocks)} adapted blocks"
          f" in {len({b['slug'] for b in blocks})} guides")
    return 0


if __name__ == "__main__":
    sys.exit(main())
