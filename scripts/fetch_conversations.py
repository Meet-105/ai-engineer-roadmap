"""Download the shared ChatGPT conversations listed in scripts/topics.json.

Uses the locally installed Google Chrome (driven by Playwright) to open each
public share page and read the share payload exactly as ChatGPT serves it.
The raw JSON is written unmodified to data/raw/<slug>.json.

Run inside the project virtual environment:
    .venv/bin/python scripts/fetch_conversations.py [--only slug ...]
"""
import argparse
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
TOPICS = json.loads((ROOT / "scripts" / "topics.json").read_text())
RAW_DIR = ROOT / "data" / "raw"

FETCH_JS = """async (id) => {
  const r = await fetch('/backend-api/share/' + id, {credentials: 'include'});
  return {status: r.status, body: await r.text()};
}"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="*", help="slugs to fetch (default: all)")
    parser.add_argument("--headless", action="store_true", help="run Chrome headless")
    args = parser.parse_args()

    topics = [t for t in TOPICS if not args.only or t["slug"] in args.only]
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=args.headless)
        page = browser.new_context(viewport={"width": 1280, "height": 900}).new_page()
        for topic in topics:
            share_id = topic["url"].rstrip("/").rsplit("/", 1)[-1]
            page.goto(topic["url"], wait_until="domcontentloaded", timeout=90_000)
            result = None
            for attempt in range(3):
                result = page.evaluate(FETCH_JS, share_id)
                if result["status"] == 200:
                    break
                time.sleep(3 * (attempt + 1))
            if result["status"] != 200:
                failures.append(topic["slug"])
                print(f"FAIL {topic['slug']}: HTTP {result['status']}", file=sys.stderr)
                continue
            payload = json.loads(result["body"])
            out = RAW_DIR / f"{topic['slug']}.json"
            out.write_text(json.dumps(payload, ensure_ascii=False, indent=1))
            print(f"ok   {topic['slug']:<45} {len(result['body']):>9} bytes  title={payload.get('title')!r}")
            time.sleep(1.5)
        browser.close()

    if failures:
        print("Failed:", ", ".join(failures), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
