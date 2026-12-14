"""Make sure the original example names never reach the published site.

Two example names in the shared conversations identified the person who asked the
questions. scripts/build_content.py replaces them in the content it generates (RULES).
This check covers everything that is published, generated or hand-written: by default
the deploy set (index.html, 404.html, .nojekyll, assets/, content/), the same paths the
deploy workflow copies. The build, scripts/check_site.py and the deploy workflow all run it.
A match may stay only on the reviewed lines in EXCEPTIONS, one of which is the footer's
copyright line: it credits the site's author by name on purpose.

The names are stored here only as SHA-256 digests plus the length of each word, so this
script doesn't spell them out. That is not secrecy: the digest of a short name can be
reversed with a dictionary in seconds, and the footer names the author anyway. It keeps the
example names out of the guides and explainers; it doesn't hide them.

Matching is whole-word (no letter directly before or after). The words of a multi-word name
may be separated by any whitespace, a hyphen, an underscore or nothing, and rules marked
anyCase match any capitalisation. JSON files are checked string by string, other text files
as a whole, each also after decoding \\uXXXX escapes, HTML character references and URL
encoding. Findings are reported with the name masked, so CI logs don't repeat it.

Standard library only, so the deploy workflow can run it without installing anything:
    python3 scripts/check_names.py            # the deploy set, from the repository root
    python3 scripts/check_names.py _site      # every file in an assembled site folder
    python3 scripts/check_names.py --repo     # every file a commit would include (honours .gitignore)
"""
import hashlib
import html
import json
import os
import re
import sys
import urllib.parse
from fnmatch import fnmatch
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Keep in sync with the "Assemble site" step of .github/workflows/deploy-pages.yml.
DEPLOY_PATHS = ["index.html", "404.html", ".nojekyll", "assets", "content"]

RULES = [
    {
        "id": 1,
        "words": [4],
        "anyCase": False,  # case-sensitive: the verb "meet" stays
        "sha256": "74567d3512cd2c293c6d4a0835e85b25d0b17faa6f3d4f9706e8219be1c1c064",
        "replacement": "Alex",
        # occurrences build_content.py replaces per guide; a change means the source changed
        "expected": {"prompting-and-model-capabilities": 4, "rag-optimization": 14, "agent-security-and-governance": 8},
    },
    {
        "id": 2,
        "words": [5, 4],
        "anyCase": True,  # digest of the lowercase form
        "sha256": "2388f6f4a901b378b80742c7a54753f4b32a3f9f872b726b4e2fa77cea73453b",
        "replacement": "Northwind Labs",
        "expected": {"rag-optimization": 16, "distributed-processing": 2},
    },
]

# Reviewed lines where a match may stay: the SHA-256 of the whole JSON string (or, in other
# files, of the stripped line) that may contain it. Changing such a line makes the check fail
# again until the new line is reviewed.
EXCEPTIONS = [
    {
        "path": "content/topics/agent-security-and-governance.json",
        "sha256": "a8274fcaa7cdda2872cb05f46f62119d97f23cf14fdd54d9e368b8dd7a068e48",
        "why": "Title of a web-search image (an ad for a conference booth) that starts with the verb.",
    },
    {
        "path": "assets/js/components/footer.js",
        "sha256": "52224b1a5a2b538e7e2d48295263896360c6218b6fb61f39d74440a1ed84f94e",
        "why": "The footer's copyright line, which credits the site's author by name on purpose.",
    },
]


def _compile(rule):
    body = r"(?:\s+|[-_])?".join(f"[A-Za-z]{{{n}}}" for n in rule["words"])
    # a lookahead, so overlapping candidates are all tried
    return re.compile(rf"(?<![A-Za-z])(?=({body})(?![A-Za-z]))")


PATTERNS = [(rule, _compile(rule)) for rule in RULES]
_sha = lambda s: hashlib.sha256(s.encode()).hexdigest()  # noqa: E731


def _key(span, rule):
    letters = "".join(re.findall(r"[A-Za-z]+", span))
    words, i = [], 0
    for n in rule["words"]:
        words.append(letters[i:i + n])
        i += n
    key = " ".join(words)
    return key.lower() if rule["anyCase"] else key


def find_names(text):
    """Non-overlapping occurrences in text: [(start, end, rule)], in order."""
    hits = []
    for rule, rx in PATTERNS:
        for m in rx.finditer(text):
            span = m.group(1)
            if _sha(_key(span, rule)) == rule["sha256"]:
                hits.append((m.start(1), m.start(1) + len(span), rule))
    hits.sort(key=lambda h: (h[0], h[0] - h[1]))
    out, last = [], -1
    for h in hits:
        if h[0] >= last:
            out.append(h)
            last = h[1]
    return out


_ESCAPE = re.compile(r"\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})")


def _variants(text):
    yield text
    if "\\" in text:
        decoded = _ESCAPE.sub(lambda m: chr(int(m.group(1) or m.group(2) or m.group(3), 16)), text)
        if decoded != text:
            yield decoded
    if "&" in text:
        decoded = html.unescape(text)
        if decoded != text:
            yield decoded
    if "%" in text:
        decoded = urllib.parse.unquote(text)
        if decoded != text:
            yield decoded


def mask(text):
    """text with every occurrence replaced by «name N»."""
    for s, e, rule in reversed(find_names(text)):
        text = f"{text[:s]}«name {rule['id']}»{text[e:]}"
    return text


def _masked(text, start, end, width=40):
    a, b = max(0, start - width), min(len(text), end + width)
    return re.sub(r"\s+", " ", f"{'…' if a else ''}{mask(text[a:b])}{'…' if b < len(text) else ''}")


class Report:
    def __init__(self):
        self.findings = []
        self.excepted = set()
        self.files = 0
        self.binary = 0

    def check_string(self, value, rel, where, allowed):
        seen = set()
        for variant in _variants(value):
            for start, end, rule in find_names(variant):
                digest = _sha(value.strip())
                if digest in allowed:
                    self.excepted.add((rel, digest))
                    continue
                if (where, rule["id"]) not in seen:
                    seen.add((where, rule["id"]))
                    self.findings.append(f"{rel}: {mask(where)}: {_masked(variant, start, end)}")

    def check_text(self, text, rel, allowed):
        seen = set()
        for variant in _variants(text):
            for start, end, rule in find_names(variant):
                line_no = variant.count("\n", 0, start) + 1
                line = variant[variant.rfind("\n", 0, start) + 1:].split("\n", 1)[0]
                digest = _sha(line.strip())
                if digest in allowed:
                    self.excepted.add((rel, digest))
                    continue
                if (line_no, rule["id"]) not in seen:
                    seen.add((line_no, rule["id"]))
                    self.findings.append(f"{rel}: line {line_no}: {_masked(variant, start, end)}")

    def check_json(self, doc, rel, allowed, where=""):
        if isinstance(doc, dict):
            for k, v in doc.items():
                path = f"{where}.{k}" if where else str(k)
                self.check_string(str(k), rel, f"{path} (key)", allowed)
                self.check_json(v, rel, allowed, path)
        elif isinstance(doc, list):
            for i, v in enumerate(doc):
                self.check_json(v, rel, allowed, f"{where}[{i}]")
        elif isinstance(doc, str):
            self.check_string(doc, rel, where or "(value)", allowed)

    def check_document(self, doc, rel):
        """Check data that is about to be published as the JSON file rel."""
        self.check_json(doc, rel, {e["sha256"] for e in EXCEPTIONS if e["path"] == rel})

    def check_file(self, path, rel):
        try:
            text = path.read_bytes().decode("utf-8")
        except UnicodeDecodeError:
            self.binary += 1  # fonts and other binary files
            return
        self.files += 1
        allowed = {e["sha256"] for e in EXCEPTIONS if e["path"] == rel}
        if rel.endswith(".json"):
            try:
                doc = json.loads(text)
            except ValueError:
                doc = None
            if doc is not None:
                self.check_json(doc, rel, allowed)
                return
        self.check_text(text, rel, allowed)

    def unused_exceptions(self, scanned):
        return [e for e in EXCEPTIONS if e["path"] in scanned and (e["path"], e["sha256"]) not in self.excepted]


def _gitignore(root):
    dirs, globs = [".git"], []
    path = root / ".gitignore"
    if path.exists():
        for line in path.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith(("#", "!")):
                continue
            (dirs if line.endswith("/") else globs).append(line.strip("/"))
    return dirs, globs


def iter_files(root, paths, respect_gitignore=False):
    """(path, relative posix path) for every file under the given paths, sorted."""
    dirs, globs = _gitignore(root) if respect_gitignore else ([], [])

    def skip_dir(rel):
        name = rel.rsplit("/", 1)[-1]
        return any(rel == d or (("/" not in d) and name == d) for d in dirs)

    def skip_file(rel):
        return any(fnmatch(rel.rsplit("/", 1)[-1], g) or fnmatch(rel, g) for g in globs)

    for p in paths:
        top = root / p
        if top.is_file():
            rel = top.relative_to(root).as_posix()
            if not skip_file(rel):
                yield top, rel
            continue
        for current, subdirs, files in os.walk(top):
            base = Path(current)
            subdirs[:] = sorted(d for d in subdirs if not skip_dir((base / d).relative_to(root).as_posix()))
            for f in sorted(files):
                rel = (base / f).relative_to(root).as_posix()
                if not skip_file(rel):
                    yield base / f, rel


def scan(root=ROOT, paths=None, respect_gitignore=False):
    report = Report()
    scanned = set()
    for path, rel in iter_files(root, paths or DEPLOY_PATHS, respect_gitignore):
        scanned.add(rel)
        report.check_file(path, rel)
    return report, scanned


def main(argv):
    args = argv[1:]
    if args == ["--repo"]:
        root, paths, ignore, label = ROOT, ["."], True, "repository files that a commit would include"
    elif len(args) == 1 and not args[0].startswith("-"):
        root, paths, ignore, label = Path(args[0]).resolve(), ["."], False, f"every file in {args[0]}"
    elif not args:
        root, paths, ignore, label = ROOT, DEPLOY_PATHS, False, "the deploy set (" + ", ".join(DEPLOY_PATHS) + ")"
    else:
        print(__doc__)
        return 2
    report, scanned = scan(root, paths, ignore)
    for e in report.unused_exceptions(scanned):
        print(f"note: exception for {e['path']} no longer matches anything ({e['why']})")
    print(f"checked {label}: {report.files} text files, {report.binary} binary files skipped, "
          f"{len(report.excepted)} reviewed exception(s) applied")
    if report.findings:
        print(f"FAIL: an original name appears {len(report.findings)} time(s):")
        for f in report.findings[:50]:
            print(f"  {f}")
        return 1
    print("ok: no original names")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
