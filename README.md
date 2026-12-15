# AI Engineer Roadmap 2.0

A static website (ready for GitHub Pages) built from 19 shared ChatGPT study-guide conversations about AI engineering. It presents them as a course: a clean reading view with everyday examples for beginners (the text as shared is one click away), a learning order in six phases, inline interactive visual explainers, a glossary, progress tracking, and a site-written API primer and capstone project.

| # | Topic | Phase |
|---|-------|-------|
| – | *Calling an LLM API (primer, written for this site)* | *Before you start* |
| 1 | LLM Fundamentals | Foundations |
| 2 | Prompting and model capabilities | Foundations |
| 3 | Embeddings, Vector Databases & Semantic Search | Retrieval & RAG |
| 4 | Advanced RAG Concepts | Retrieval & RAG |
| 5 | RAG optimization | Retrieval & RAG |
| 6 | RAG and LLM evaluation | Retrieval & RAG |
| 7 | Agent fundamentals | Agents |
| 8 | Advanced agent architectures | Agents |
| 9 | MCP and agent communication | Agents |
| 10 | Caching and model routing | Scale & Reliability |
| 11 | LLM systems at scale *(shared as “Distributed processing”)* | Scale & Reliability |
| 12 | Reliability and observability | Scale & Reliability |
| 13 | Agent and production evaluations | Evaluation & Security |
| 14 | Application and LLM security | Evaluation & Security |
| 15 | Agent security and governance | Evaluation & Security |
| 16 | Local and hosted model serving | Serving & Deployment |
| 17 | High-performance inference | Serving & Deployment |
| 18 | Containerization and orchestration | Serving & Deployment |
| 19 | Production deployment | Serving & Deployment |
| – | *Capstone: a production-ready knowledge assistant (written for this site)* | *After Phase 6* |

The order and phases live in [`scripts/topics.json`](scripts/topics.json) and [`scripts/roadmap.json`](scripts/roadmap.json); the build refuses topic relations that point backwards in this order.

## What the site offers

- **Study guides.** Each answer was shared in ChatGPT's GenUI format (cards, tables, quizzes, charts, code, math, images, citations). The site runs each answer's own rendering program with a local component set, so text, examples and quizzes appear as they did in ChatGPT.
- **Everyday examples.** Ten guides explained their concepts with enterprise-security examples (ServiceNow, AWS Inspector, vulnerability scanners) that a beginner can't follow without that job. In the clean view they use everyday ones instead: gadget support documents, an online store, a weather API, flights, food delivery, a library. Each of these guides opens with an “About the examples” note that says which names are made up, and words from the examples that a beginner may not know (API key, Bluetooth pairing, firmware, roaming, pull request) are site-written *example terms* in the glossary. See [Adapted examples](#adapted-examples).
- **Clean reading view (default).** Shows the everyday examples and hides what reads like a chat rather than a course: the raw prompt, the “Worked for …” line, suggested follow-up prompts, memory pills, the answer's own title, and a reviewed list of personal sections, asides and table rows (see [Editorial layer](#editorial-layer)). Headings get one size per rank, web-search images collapse into a “N images from the web · show” line (real diagrams on a keep-list stay inline), and a hidden section or table row leaves a numbered stub so the numbering stays honest. **Show original** in the topic header brings everything back exactly as shared, original examples included; the choice is remembered per guide.
- **Learning aids around the text.** A summary (what you'll learn, with chips that jump to sections; prerequisites; what it leads to), a sidebar that expands the current section, a floating next/previous-section control (it slides away while you scroll down or when it would cover an open visual, and comes back when you scroll up), “See it” cards that open the matching visual explainer inline, cross-links where a concept is taught in more depth in another guide, glossary terms with hover definitions, and a wrap-up (key takeaways, check yourself, go deeper, where the topic fits, shared concepts, mark as complete).
- **Glossary** (`#/glossary`): 127 terms, each defined by a verbatim quote (whole sentences) from the guide that teaches it, linked to the section that teaches it, and 5 example terms defined by this site. In the guides, terms taught in another guide are underlined with the same definition; example terms have a dashed underline and an “Example term” tag.
- **Visual explainers:** 4–6 interactive scenes per topic (attention heads, temperature/top-p sampling, KV cache, retrieval metrics, semantic-cache thresholds, rate limiters, canary rollouts, PagedAttention, …), inline in the guides and collected on each topic's *Visual explainers* tab.
- **How it relates:** a home *system map* that numbers one request's path through a production AI system (with a guided tour), a *topic dependency graph*, and a *concept map* (a concept × topic matrix, or a network that draws the links of the concept you select).
- **Progress** (stored in this browser only): percent read and completion per topic, phase progress and “continue where you left off” on the home page; the capstone keeps its own checklist.
- Full-text search (⌘K / `/`) that ranks definitions first, light & dark themes, keyboard navigation, responsive layout with swipe cues on wide diagrams.

## Editorial layer

[`scripts/editorial.json`](scripts/editorial.json) is the reviewed source of truth for the clean view: hidden sections (by guide and section id), hidden asides (exact paragraph text), hidden table rows (exact cell texts; the first cell stays so numbered steps stay honest), ChatGPT interface parts, and the image keep-list, each with a reason. `build_content.py` fails if an entry no longer matches the content, and `check_site.py --fidelity` verifies that the clean view hides exactly these items while “Show original” renders every text constant of every answer.

Two example names in the conversations identified the person who asked the questions. `build_content.py` replaces them in the generated content, and the affected guides say so and don't link their original share. [`scripts/check_names.py`](scripts/check_names.py) then scans everything that gets published (`index.html`, `404.html`, `.nojekyll`, `assets/`, `content/`), including the hand-written visual explainers and pages. The build, `check_site.py` and the deploy workflow all run it and fail if either name appears in any capitalisation or spelling variant, apart from two reviewed lines: a web-search image title where the word is a verb, and the footer's copyright line, which credits the site's author by name. Editing either line makes the check fail until the new line is reviewed. Findings are printed with the name masked.

The script stores the names only as SHA-256 digests with their word lengths, so it doesn't spell them out itself. That is not privacy protection: the digest of a short name can be reversed with a dictionary in seconds, and the footer names the author anyway. It keeps the example names out of the guides and explainers; it doesn't make them secret. Also, `scripts/topics.json` lists every share URL, and the shares themselves, which show the original names, stay public until you delete them in ChatGPT.

Cross-links (`crossLinks` in `roadmap.json`) give each concept taught in several guides one home section. Glossary entries (`scripts/glossary.json`) name a home section; the build quotes whole sentences from it (with the list a lead-in introduces, when there is one) or a row of the same guide's summary table, and fails rather than end a quote on a lead-in or cut a list apart.

## Adapted examples

The ten guides with enterprise-security examples (#1–5, #7–9, #11, #12) show everyday ones in the clean view. [`scripts/example-adaptation.md`](scripts/example-adaptation.md) is the plan (contexts, cast, rules) and [`scripts/example-adaptation-exact.md`](scripts/example-adaptation-exact.md) lists every change as an exact original and replacement: text blocks, code blocks, string literals of a guide's rendering program (quiz questions), web images of the old examples, and lines of the visual explainers. [`scripts/apply_examples.py`](scripts/apply_examples.py) applies it, whole blocks only: a row that doesn't match a whole block exactly, or a block replaced twice, stops it before anything is written.

- `content/topics/*.json` keeps the text as shared. The replacements are recorded in `editorial.json` (`adapted`), and the browser swaps them in for the clean view, so **Show original** is the shared text, not a copy of it. The build checks every entry against the shared text again, and the search index, outline and glossary quotes follow the clean view.
- The visual explainers are written by this site, so their lines are changed in place and always use the everyday examples; `adapted.visuals` records a checksum of each changed file.
- Five headings change, and with them their anchors (listed in the exact file). Nothing on the site links to the old anchors.

```bash
.venv/bin/python scripts/apply_examples.py --check     # does every row match, and which guides are applied?
.venv/bin/python scripts/apply_examples.py 4           # apply guides (topic number or slug), or --all
.venv/bin/python scripts/build_content.py && .venv/bin/python scripts/check_site.py --fidelity
```

## Project layout

```
index.html, 404.html, .nojekyll      static entry points (hash routing: #/topic/<slug>[/visual | /guide/<section>])
assets/
  css/          base.css (app), genui.css (shared answers), viz.css (visualizations),
                pages.css (primer, capstone), reading.css (clean view, topic page, glossary, home progress)
  js/
    main.js     app shell and routes
    genui/      runtime + components that render the shared answers; editorial.js = clean reading view
    pages/      home, topic, glossary, map, primer (#/start), capstone (#/capstone)
    lib/        data loading, routing, progress and preference storage, icons, overlay
    viz/        visualization toolkit (kit.js), global maps, topics/<slug>.js scenes
  vendor/       pinned Preact, htm, KaTeX, highlight.js, Lucide icons (no CDN at runtime)
content/
  index.json    manifest: phases, topics, normalized outlines, chips, stats, relations, concept graph
  glossary.json glossary terms and their quoted definitions
  search.json   search index (clean-view text)
  topics/       one file per conversation: prompt, answer, editorial data and cross-links
scripts/
  topics.json           the 19 share URLs, in learning order
  roadmap.json          phases, relations, cross-links and concept patterns
  editorial.json        reviewed clean-view list (hidden sections/asides/rows, chat UI, image keep-list, adapted examples)
  glossary.json         glossary terms, patterns and home sections; example terms
  example-adaptation.md, example-adaptation-exact.md   the adapted examples: plan and exact rows
  apply_examples.py     applies the exact rows to editorial.json and the visual explainers (whole blocks only)
  fetch_conversations.py  downloads the shares with Google Chrome (Playwright)
  build_content.py      raw shares -> content/ (validates programs, applies the editorial layer)
  check_names.py        fails if an original example name is in the published files (stdlib only)
  vendor_assets.py      re-downloads the pinned front-end libraries
  serve.py              local preview server that always serves your latest edits (stdlib only)
  check_site.py         serves the site and checks every page in Chrome
  a11y_check.py         axe-core accessibility audit in Chrome
```

## Local development

All tooling runs inside a project virtual environment — nothing is installed system-wide.

```bash
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt

# preview the site
.venv/bin/python scripts/serve.py         # then open http://localhost:8000
```

`index.html` must be served over HTTP (opening it from disk blocks the `fetch` of `content/`). `scripts/serve.py` is `http.server` plus a `Cache-Control: no-cache` header. With plain `python -m http.server`, a normal reload can keep running cached copies of edited scripts until you hard-reload (Cmd+Shift+R or Ctrl+Shift+R).

### Refreshing the content

```bash
.venv/bin/python scripts/fetch_conversations.py   # opens Google Chrome, saves data/raw/<slug>.json
.venv/bin/python scripts/build_content.py         # regenerates content/ (--review prints chips, wrap-up and glossary picks)
```

`fetch_conversations.py` uses your installed Google Chrome (via Playwright's `channel="chrome"`) to read each public share. `build_content.py` keeps only what is visible in the shared conversation and refuses to publish an answer whose rendering program touches browser globals. Raw downloads in `data/raw/` are git-ignored.

### Verifying

```bash
.venv/bin/python scripts/check_site.py --fidelity
```

Runs the name check, then visits every page in headless Chrome and reports console errors, failed requests and layout overflow. With `--fidelity` each guide is checked in both views: “Show original” must render every text constant of the shared answer (quiz feedback that appears only after you answer is reported separately) and the shared version of every adapted code block and quiz question, the clean view may hide only the reviewed items and must show each adapted replacement instead of its original, and no web image may load in the clean view unless it is on the keep-list. Add `--original` to open guides in the original view, `--scene-shots /tmp/scenes` to save screenshots of every visual explainer, `--theme light` or `--width 390` for other variants.

```bash
.venv/bin/python scripts/a11y_check.py --theme light      # axe-core accessibility audit of every page (add --original)
```

axe-core is a test-only tool: the script downloads it once into `.venv/share/axe-core/` and injects it into the page under test; it is not part of the published site.

```bash
python3 scripts/check_names.py           # the deploy set (also run by the build, check_site.py and the deploy workflow)
python3 scripts/check_names.py --repo    # before committing: every file a commit would include (honours .gitignore)
```

## Deploying to GitHub Pages

1. Create a GitHub repository and push this folder to its `main` branch.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow in [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) runs the name check and publishes `index.html`, `404.html`, `.nojekyll`, `assets/` and `content/` on every push to `main`.

Alternatively choose **Deploy from a branch** (root of `main`); the site needs no build step. That publishes every committed file and skips the workflow's name check, so run `python3 scripts/check_names.py --repo` before pushing. All paths are relative, so it works under `https://<user>.github.io/<repo>/`.

## Notes

- Study-guide text and code come from the shared ChatGPT conversations. Two changes are made: the example-name replacement described above, and the everyday examples of the ten adapted guides, which the clean view shows instead of the original ones (“Show original” shows the text as shared). The primer, capstone, glossary selection, visual explainers, maps and concept detection are additions by this site; numbers inside visualizations are illustrative unless they come from the guide.
- Web images inside the answers load from the original OpenAI image URLs, with a link to their source page, only when shown; they are not re-hosted. If one disappears, its title and source link remain.
- A Content Security Policy restricts scripts, connections and images to the site itself and the image hosts used by the answers.
- Third-party libraries are vendored under `assets/vendor/` with their licences (MIT, Apache-2.0, BSD-3-Clause, ISC).
