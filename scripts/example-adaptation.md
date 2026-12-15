# Example adaptation

Status: **implemented** (2026-12-15). [`apply_examples.py`](apply_examples.py) applied every row of [example-adaptation-exact.md](example-adaptation-exact.md); the clean view shows the everyday examples and “Show original” the text as shared (see the README, “Adapted examples”). Replaces the enterprise-security / ServiceNow examples in
the guides, their visual explainers, the capstone and the primer with everyday examples that a
beginner can follow without domain knowledge.

Revision 2 adds an understandability review (section 0), a context layer for beginners (sections
2a and 2b), fixes to examples that broke their own "Must stay true" rule, and rows for lines the
first draft didn't map. Changed and added rows are marked **(rev 2)**.

Revision 3 resolves those gaps line by line in [example-adaptation-exact.md](example-adaptation-exact.md): 256 exact replacements, checked against the
current guides and visuals (every original found, no old-scenario word left in the affected areas,
the affected demos behaving exactly as before). Rows below that disagreed with it now match it **(rev 3)**.

Revision 4 extends [example-adaptation-exact.md](example-adaptation-exact.md) with groups B1–B12 (780 exact replacements in all): the lines review 3 found
without a row, the visual code that depends on the old words, examples that contradicted themselves
(the #7 timetable, #9's second MCP server, #5's Ragas label, #11's three-field output, #12's fourth
span), and diagram labels shortened to fit their boxes, checked in Chrome. B10–B12 finish #8's guide
text, #9 sections 1–6 and #12 section 3, so **all ten adapted guides are now exact in full**; the exact
file lists what is deliberately left. Changed rows are marked **(rev 4)**.

Revision 5 records the implementation. Applying the rows found shared text outside the text and code
blocks, now group B13 of the exact file: two quiz questions and a diagram's tool list inside the guides'
rendering programs, and two web images of Jira pages. The "About the examples" notes (2a) and the example
terms (2b) were checked against the final text and changed where they named things the guides don't
use; the capstone and primer (section 4) use the new examples. Changed rows are marked **(rev 5)**.

## 0. Understandability review (revision 2)

**Verdict: the chosen contexts work for beginners.** Gadgets, online shopping, flights, food
delivery, a library, a weather API, books and movies need no profession. Three things still stood
in the way, and this revision addresses each:

1. **The made-up names arrive unannounced.** Lumo, SkyCast, Brightline Air, ShopRight, QuickBite,
   Riverside Library and Bluebird Co. are new to every reader, who can't tell a fictional brand
   from a real product they're expected to know. Each adapted guide now opens with a one-sentence
   "About the examples" note (2a).
2. **A few everyday words still need a gloss.** API key, webhook, Bluetooth pairing, firmware,
   roaming and pull request get site-written "Example term" entries (2b). Elsewhere the wording
   itself changes: city names instead of airport codes and "connecting flight" instead of "onward
   connection" (#7), "backup" instead of the database term "replica" (#8), "Loans" instead of the
   library term "Circulation" (#9), and cooking rice instead of a sourdough starter, which many
   readers have never made (#5).
3. **A half-adapted guide would be harder than either version.** A scan of the 10 guides and their
   visuals found old-scenario lines the first draft didn't map, enough to leave two scenarios side
   by side: #3's AWS IAM examples (its question, search results, error code, code and database
   demo), #4's AccessDenied documents, parsing tables and BM25 corpus, GraphRAG's community labels
   and fourth search type, #7's "configuration item", #8's "security administrator", #9's
   ServiceNow UI steps and capability list, #12's "AWS Search Tool", and the scene summaries of #2,
   #7 and #9. They now have rows, and rule 9 with a wider leftover scan (checklist step 5) keeps it
   that way. Revision 3 resolves them line by line in [example-adaptation-exact.md](example-adaptation-exact.md).

**Examples that broke their own rule, now fixed:**

- **#5 GraphRAG:** "…adapted into the film *Low Tide*" shared "film" with the question about the
  Lisbon *Film* Festival, so the visual's note "the bridge chunk shares no words with the question"
  would have been false. Now "…adapted into a movie called *Low Tide*". "Won Best Score" also read
  like a retrieval score in a guide full of scores; now "won the Audience Award".
- **#3 semantic search:** the new question and the new documentation sentence both said "API key",
  which undoes the guide's point that "the wording is different, but the meaning is closely
  related". The question is now "How does my app authenticate with SkyCast?".
- **#4 BM25:** the guide explains that D3 contains the task words but not the product; the first
  draft's D3 also contained "Lumo". D3 is now "Speaker Bluetooth setup guide", and the example
  query is "Lumo Buds Bluetooth setup", so the hybrid question ("pairing failures") shares no word
  with D3, as in the original (revision 3, checked by running the demo's BM25).
- **#7 ReAct visual:** `search_flights(from=…)` isn't valid Python (`from` is a reserved word) and
  used airport codes; now `origin="Lisbon", destination="Amsterdam"`.
- **Capstone:** the question listed under "documents with an exact error code" had no error code;
  now "What does error E-1042 on my Lumo Speaker mean?".

## 1. Rules every replacement follows

1. **No single domain.** Each guide gets the everyday context that best fits its concept. Inside one
   guide the examples stay in **one** context, because they build on each other (the same documents,
   the same agent, the same records).
2. **Same teaching property.** A replacement must keep whatever made the original work: an exact rare
   identifier for BM25, two chunks that only differ by source for contextual retrieval, a bridge
   document that shares no words with the question for GraphRAG, an irreversible action for
   human-in-the-loop, a side effect for idempotency, graded relevance for nDCG, and so on. The
   "Must stay true" column records this for every row.
3. **Familiar to any developer.** Contexts need no profession: shopping, travel, gadgets, food
   delivery, a library, a weather API, books and films, phone plans, school science.
4. **Fictional names, real technology.** Companies, products, people and codes are invented (no real
   brand plays a role in an example). Real tools that the guide is *teaching* stay (LangGraph, MCP,
   pgvector, Ragas, GitHub as the familiar developer ticket system).
5. **Numbers stay valid.** Metric values (Recall@K, RR, nDCG, BM25 statistics, token counts) are kept
   or recomputed; code still runs.
6. **Topic and visual change together**, so "the question from the guide" in a visual still matches.
7. **Original is one click away.** Adapted guides are labelled "Examples adapted for this site";
   *Show original* restores the original text. Adapted blocks are listed in `editorial.json` so the
   fidelity check knows exactly what changed.
8. **Introduce the made-up world.** Every adapted guide opens with a one-sentence "About the
   examples" note (2a), and any word from the example world that a beginner may not know gets a
   site-written "Example term" (2b). **(rev 2)**
9. **All or nothing per scenario.** No sentence, code line or visual label of the old scenario stays
   next to the new one. Run the leftover scan (checklist step 5) before calling a guide done. **(rev 2)**

## 2. The cast (shared fictional world)

Names are reserved so contexts never collide. **(rev 5)** Not every name made it into the final text:
the guides leave the airline (#7) and the marketplace (#8) unnamed, so *Brightline Air* and *ShopRight*
appear nowhere; *Riverside Library* is only in #9's visual and *Corner Shop* only in #2's returns example
and the capstone. The notes in 2a name only what the guides use.

| Entity | Used in | Details |
|---|---|---|
| **Lumo** (consumer-electronics brand) | #1, #4, capstone | Lumo Buds (LB‑1), **Lumo Buds Pro (LB‑PRO‑2)**, Lumo Phone X, Lumo Speaker, Lumo app. Error **E‑1042** = speaker can't reach Wi‑Fi. Message *"Device not found"* = pairing failure. Setting `anc_level` = noise-cancellation strength, 0–10 **(rev 2)**. |
| **SkyCast Weather API** | #3 | `GET /v1/forecast`, `GET /v1/alerts`, key in `X-API-Key` header, 60 requests/min, HTTP 429 when exceeded, webhooks for weather alerts. Error `SC-403-INVALID-KEY` = missing or wrong key **(rev 2)**. |
| **Corner Shop** (online store) | #2, capstone | Orders `A-10293`…, support tickets `TCK-…`, returns via **RMA** (Return Merchandise Authorization). |
| **Brightline Air** (airline) | #7 | Booking reference **BK‑10045**, passenger **Sam Rivera**, flight **BL 482** Lisbon → Amsterdam at 10:15 (cancelled), **BL 486** at 12:40 (4 seats left; lands about 16:30 Amsterdam time), connecting flight **BL 911** Amsterdam → Oslo at 18:30. Cities are written out, never airport codes **(rev 2)**. The earlier timetable was impossible: BL 486 at 18:40 lands around 22:30, after a 21:30 BL 911 **(rev 4)**. |
| **ShopRight** (marketplace) | #8 | Claims `CLM-2026-12345` ("blender arrived broken", €49.99), refunds over €500 need a manager. The approval example uses its own claim, `CLM-2026-12398` (€780, over the €500 limit), so it never contradicts the €49.99 blender **(rev 4)**. |
| **Riverside Library** | #9 | Books with ISBN and IDs like `BOOK-12345` (so they can't be mistaken for Brightline's booking `BK-10045`), members, loans, late fees; tables `books` and `loans`; resource `library://books/schema` **(rev 2)**. The book that `get_book` returns is *The Glass Orchard*, so it can't be mistaken for #5's novel **(rev 4)**. Roles in §6: member (reads), librarian (also updates), administrator (also deletes); scopes `books:read/update/delete` and `loans:create`; the prompt example's member is `MEM-1024` **(rev 4)**. |
| **QuickBite** (food delivery) | #12 | Restaurant *Pasta Place*, orders `QB-1001`…, "my usual Friday lunch". The idempotency example orders a Margherita pizza from Pasta Place twice: `QB-1001` and `QB-1002` **(rev 4)**. |
| **Bluebird Co.** (employer) | #11 | HR handbook, parental-leave policy; Company A in multi-tenancy. |
| **Nora Quinn** (novelist) **(rev 4)** | #5 | Wrote *Silent Harbor* → adapted into a movie called *Low Tide* → won the Audience Award at the *Lisbon Film Festival* **(rev 2)**. Earlier drafts called the novelist Alex, but the guides already use Alex for #2's résumé example and for the build's name replacement **(rev 4)**. |
| **TelcoOne vs Wavelink** (mobile carriers) | #5 | Each plan's list of countries where you can use your phone at no extra cost (roaming) **(rev 2)**. |

### 2a. "About the examples" notes **(rev 2, final text rev 5)**

Site-written, shown at the top of each adapted guide with a “Show original” link (in “Show original” the
note says the guide is shown as shared). They say which names are made up and what the reader can
picture. Revision 5 checked each against the final text: the earlier drafts named Brightline Air,
ShopRight, Riverside Library, product reviews and an HR handbook, which the guides never mention. The
notes live in `scripts/editorial.json` (`adapted.notes`); the build requires one for every adapted guide.

| Guide | Note |
|---|---|
| #1 | Section 9 imagines an assistant for the product documentation of Lumo, a made-up electronics brand, answering a question about its Lumo Buds Pro earbuds. |
| #2 | The examples use the customer support of Corner Shop, a made-up online store. Customers write in about their orders (order numbers look like A-10293), and each request is tracked as a support ticket. |
| #3 | The examples use the developer guide of SkyCast, a made-up weather service. Apps call its web API for forecasts and send a secret API key with every request. |
| #4 | The examples use the support documents of Lumo, a made-up electronics brand that sells Lumo Buds Pro earbuds, the Lumo Phone X and the Lumo Speaker. Exact codes such as error E-1042 show why keyword search still matters. |
| #5 | Each section brings its own small everyday example: resetting an account password, cooking rice, a novel that became a movie, two mobile carriers' roaming plans and photosynthesis. All names are made up. |
| #7 | The examples follow an AI agent that rebooks a passenger whose flight was cancelled. Flight numbers such as BL 482 and the booking reference BK-10045 are made up. |
| #8 | The examples follow a refund-claim system at an online marketplace. A customer reports that a blender arrived broken (claim CLM-2026-12345, €49.99), specialist agents check the claim, and refunds over €500 need a manager's approval. Claim numbers are made up. |
| #9 | The examples use tools many developers know, GitHub (where teams track bugs as “issues”), Slack and Google Calendar, and a made-up library system with books, members, loans and late fees. |
| #11 | The examples use everyday customer support: complaints about late deliveries, support emails sorted into categories and an online store's return requests. The company names are made up. |
| #12 | The examples use an assistant for QuickBite, a made-up food-delivery app that looks up and places orders for the user. |

### 2b. Example terms for the glossary **(rev 2, final list rev 5)**

The guides never define these words, so the entries are written by the site and labelled as such:
their own "Terms from the examples" group on the glossary page, a dashed underline in the clean view of
the guides listed and an "Example term" tag in the hover card, so learners can tell them apart from the
AI concepts they need to learn. They live in `scripts/glossary.json` (`exampleTerms`); the build checks
that each one occurs in the adapted text of its guides. Revision 5 dropped *Webhook* (the final #3 text
never uses it) and #1 from *Bluetooth pairing* (its question says "pair").

| Term | Guides | Site-written definition |
|---|---|---|
| API key | #3 | A secret code that identifies your app when it calls a web service. SkyCast, the made-up weather service in the examples, expects it in an HTTP header named X-API-Key. |
| Bluetooth pairing | #4 | Connecting two Bluetooth devices, such as earbuds and a phone, for the first time, so that they recognise each other and reconnect automatically later. |
| Firmware | #4 | The software built into a device such as earbuds or a speaker. A firmware update replaces it with a newer version. |
| Roaming | #5 | Using your mobile phone plan in another country through a partner network. Some plans include certain countries at no extra cost. |
| Pull request | #9 | A proposed change to code on GitHub that teammates review before it is merged into the project. |

Words that are already plain (order, refund, booking, late fee, warranty) get no entry.

## 3. Per-guide mapping

### #1 LLM Fundamentals — one example (§9)

Exact strings for the §9 example: § B9 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 9. How these concepts connect | "an AI assistant that answers questions about ServiceNow technical documentation" | "an AI assistant that answers questions about Lumo's product documentation" | A docs assistant |
| 9 | `How does the AWS Inspector integration identify vulnerable packages?` | `How do I pair Lumo Buds Pro with a Windows laptop?` | A specific how-to question that becomes tokens |

### #2 Prompting and model capabilities — Corner Shop customer support

Exact strings for the whole guide and its visual, including the structured-output validator: § B2 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| Few-shot: when to use | "Categorizing security vulnerabilities"; classify descriptions as Critical/High/Medium/Low | "Prioritizing support tickets"; classify customer messages as **Urgent/High/Normal/Low** | Four ordered labels |
| Structured outputs: real-world | "AI-powered security vulnerability analyzer" | "AI-powered support-ticket analyzer" | |
| ″ | "CVE-2026-12345 affects a server. The vulnerability has a critical severity." | "Order A-10293 arrived damaged. The customer is asking for a refund." | Free text with an ID, a category and an implied priority |
| ″ JSON | `{"cve": "CVE-2026-12345", "severity": "Critical", "asset_type": "Server", "requires_attention": true}` | `{"order_id": "A-10293", "issue": "damaged_item", "requested_action": "refund", "requires_attention": true}` | Same field count and types (string, enum, enum, boolean) |
| Visual: schema check | regex `^CVE-\d{4}-\d{4,}$`; "valid schema, wrong fact" = severity "Low" | regex `^A-\d{5}$`; enums for `issue` and `requested_action`; wrong fact = `"issue": "late_delivery"`; business rule: refund requests must set `requires_attention: true` (“Break a business rule” = a refund with `false`); the fact check maps each enum value to the word the source uses (`damaged_item` → “damaged”) **(rev 4)** | One format rule, one factual error that passes the schema; each Try button fails exactly one check, as before **(rev 4)** |
| Function calling **(rev 2)** | "Create a Jira ticket" / "Extract Jira ticket details" | "Create a support ticket" / "Extract order details from a customer email" | Action vs extraction, inside the guide's one store (the first draft's calendar example left it) |
| Function calling: real-world | `get_vulnerability_details()`, `get_asset_information()`, `create_incident()` | `get_order_status()`, `get_customer_profile()`, `create_support_ticket()` | Two reads, one write |
| Fine-tuning vs prompting, Approach A | Prompt defining ServiceNow VR jargon: VIT, TPE, VR | Prompt defining Corner Shop returns jargon: **RMA** = Return Merchandise Authorization, **DOA** = Dead On Arrival, **RTS** = Return To Sender | Three internal acronyms the base model can't know |
| Approach B | `{"input": "What is a VIT?", "output": "A Vulnerable Item represents..."}` | `{"input": "What is an RMA?", "output": "A Return Merchandise Authorization is..."}` | |
| LoRA adapter name | `servicenow-vr-adapter` | `cornershop-returns-adapter` | |
| Distillation: practical example | Teacher model that analyzes security vulnerabilities; collect vulnerability descriptions | Teacher model that analyzes product reviews; collect representative reviews (“analyzes”, because the guide goes on to “routine classification”) **(rev 4)** | Expensive teacher → cheap student |
| §13 Real-world project | "AI-powered vulnerability assistant… vulnerabilities, assets, security findings" | "AI-powered customer-support assistant… orders, products, delivery problems" | |
| §13 user request | "Find all critical vulnerabilities affecting my production servers. Also, create an incident for the most severe vulnerability." | "Find all my orders delayed by more than 7 days. Also, open a support ticket for the one delayed the longest." | A read across many records plus one sensitive write |
| §13 architecture labels | "examples of vulnerability classification and incident creation", "internal APIs to retrieve vulnerabilities and create incidents" | "examples of ticket prioritization and ticket creation", "internal APIs to look up orders and create tickets" | |
| §13 schema line **(rev 2)** | "Returns vulnerability information in a predefined JSON schema." | "Returns order information in a predefined JSON schema." | |
| Visual: assistant flow | `vulns · incidents`, `get_vulnerability_details(severity="Critical", environment="production")`, `create_incident(…)` | `orders · tickets`, `get_orders(status="delayed", min_days=7)`, `create_support_ticket(…)` | Same steps: system prompt → tool call → sensitive write → schema |
| Visual: scene text **(rev 2)** | summary "Step through the guide’s vulnerability assistant…"; option label "CVE analyzer"; "a few examples of classification and incident creation" | "Step through the guide’s support assistant…"; "Ticket analyzer"; "a few examples of ticket prioritization and ticket creation" | The visual's words match the guide |

Unchanged: the candidate-résumé structured-output example ("Alex, 3 years of experience").

### #3 Embeddings, vector DBs & semantic search — SkyCast Weather API docs

Exact strings for all of #3, prose, code and visual: [example-adaptation-exact.md](example-adaptation-exact.md) § A1. Where a row below words a replacement differently, A1 wins. **(rev 3)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 1. Bigger picture | "ServiceNow integration documentation" | "SkyCast Weather API documentation" | A long technical document set |
| ″ query **(rev 2)** | *"How do I authenticate with AWS Security Hub using an IAM role?"* | *"How does my app authenticate with SkyCast?"* | Shares no words with the documentation sentence below (the first draft's question repeated "API key") |
| ″ documentation sentence **(rev 2)** | "Configure cross-account access using an AssumeRole operation." | "Include your secret key in the X-API-Key header of every request." | Same meaning as the question, different words |
| ″ pipeline box **(rev 2)** | "How do I authenticate using an IAM role?" | "How does my app authenticate with SkyCast?" | One question throughout the guide |
| Sample questions **(rev 2)** | "How do I validate AWS credentials?" | "How do I check that my API key works?" | |
| 4.1 Chunking | "a 100-page PDF containing ServiceNow integration documentation" with "Vulnerability mappings" / "Vulnerability field mappings" | "a 100-page PDF of the SkyCast developer guide" with "Response fields" / "Response field reference" | One section heading per topic |
| D. Semantic chunking | "Paragraph 3: Vulnerability mappings" | "Paragraph 3: Response field reference" | |
| ″ paragraph 2 **(rev 2)** | "Paragraph 2: IAM role configuration" | "Paragraph 2: API key setup" | |
| 4.5 Python chunking text | "Vulnerability findings are processed using the ListFindings API." | "Forecasts are retrieved using the GET /v1/forecast endpoint." | |
| ″ and the chunking visual **(rev 2)** | "AWS authentication can be performed using IAM roles."; scene summary "…on an AWS integration document…" | "SkyCast authenticates every request with an API key."; "…on the SkyCast developer guide…" | The demo's nine sentences keep their exact lengths (§ A1) **(rev 3)** |
| Metadata example **(rev 2)** | "AWS Integration Documentation"; `"document_id": "aws-integration-001"`; "source: AWS documentation" | "SkyCast Developer Guide"; `"document_id": "skycast-guide-001"`; "source: SkyCast documentation" | |
| 5.5 Vector search results | "5. AWS Security Hub integration setup" | "5. SkyCast webhook setup" | A plausible but lower-ranked result |
| ″ other results **(rev 2)** | "1. AWS IAM role configuration", "3. AWS credential validation" | "1. API key setup", "3. Checking that your API key works" | The top results answer the question **(rev 3)** |
| Python search example **(rev 2)** | `query = "How does AWS authenticate using IAM roles?"` | `query = "How does my app authenticate with SkyCast?"` | |
| 11.2 Hybrid search **(rev 2)** | "What is the error code AWS-403-ACCESS-DENIED?" | "What does error code SC-403-INVALID-KEY mean?" | An exact identifier that vector search can miss |
| 10.2 Ingestion | "AWS Security Hub integrates with external systems." / "Vulnerability findings are retrieved using the ListFindings API." | "SkyCast sends weather alerts to registered webhooks." / "Forecasts are retrieved using the GET /v1/forecast endpoint." | |
| Visual strings | "STS AssumeRole returns temporary credentials", "The application assumes a role using STS…", "Each finding is mapped to a vulnerable item.", "Vulnerability field mappings", "Security Hub integration setup", collection `servicenow_docs` | "API keys are sent in the X-API-Key header", "The application sends its API key with every request and receives JSON.", "Each forecast lists hourly temperature and chance of rain.", "Response field reference", "Webhook setup", collection `skycast_docs` | |
| Visual: question and database demo **(rev 2)** | "Process B runs for every question: “How does AWS authenticate using IAM roles?”"; note "“How do I authenticate using AWS IAM roles?” embedded as…"; short label "“How does AWS…”"; rows 1 "AWS authentication using IAM roles", 3 "Cross-account access configuration" (platform), 4 "AWS credential validation", 6 "Vulnerability field mappings", 8 "Security Hub integration setup"; source `aws_docs` | The guide's question in all three places, short label "“How does my app…”"; rows 1 "Authenticating with your API key", 3 "Sharing one API key across several apps" (platform), 4 "Checking that your API key works", 6 "Rate limits and HTTP 429", 8 "Verifying webhook signatures"; source `skycast_docs` | Rows tagged `security` stay security topics and row 3 stays close in meaning but in another department, so the guide's unchanged "documentation belonging to the security team" filter still visibly removes it. For this demo, rows 6 and 8 replace the first draft's "Response field reference" and "Webhook setup" |

### #4 Advanced RAG Concepts — Lumo support knowledge base

Exact strings for the BM25, hybrid, query-rewriting, HyDE, parent-child and §10 rows and their four demos: [example-adaptation-exact.md](example-adaptation-exact.md) § A2. **(rev 3)**

Exact strings for the intro, contextual retrieval, metadata filters, document parsing and their demo code: § B1 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| Intro | "How do I configure AWS Inspector integration in ServiceNow?"; KB about "AWS Inspector, AWS Security Hub, credentials, API configurations, vulnerability mappings, troubleshooting" | "How do I pair Lumo Buds Pro with a Windows laptop?"; KB about "Lumo phones, earbuds, speakers, accounts, warranty and troubleshooting" | |
| BM25 example docs **(rev 2)** | D1 "AWS Inspector integration configuration and authentication", D2 "AWS Security Hub vulnerability findings", D3 "Configuring Tenable integration in ServiceNow" | D1 "Lumo Buds Pro pairing and Bluetooth setup", D2 "Lumo Phone X battery troubleshooting", D3 "Speaker Bluetooth setup guide" | D1 has every query word, D2 only the brand, D3 the task words without the brand or product, as the guide says; and the hybrid question ("pairing failures") shares no word with D3, as in the original **(rev 3)** |
| BM25 query **(rev 3)** | `AWS Inspector integration configuration` | `Lumo Buds Bluetooth setup` | |
| TF explanation **(rev 2)** | "D1 contains AWS, Inspector, integration, and configuration." / "D2 contains AWS and Security Hub." / "D3 contains integration and configuration." | "D1 contains Lumo, Buds, Bluetooth, and setup." / "D2 contains Lumo and Phone X." / "D3 contains Bluetooth and setup." **(rev 3)** | |
| IDF explanation | "Inspector appears in 5 documents… more distinctive than AWS" | "Buds appears in 5 documents… more distinctive than Lumo (in almost every document)" | A rare term vs a common term |
| ″ **(rev 2)** | "AWS appears in 100 documents." | "Lumo appears in 100 documents." | |
| Length normalisation | 100 vs 5,000-word documents "containing Inspector 5 times" | same lengths, "containing Buds 5 times" | Same numbers |
| When is BM25 useful **(rev 3)** | identifiers `TS-999`, `STRY64948419`, `vprv1_risk_score`, `TenableCSComputeVulnerabilitiesProcessor` | `E-1042`, `RC64948419`, `anc_level`, `LumoPairingRetryHandler` | Four distinct exact identifiers (the first draft mapped two of them to E-1042) |
| Hybrid search | query "How can I resolve authentication failures in AWS Inspector?"; doc B "AWS Inspector authentication configuration and credential validation procedure."; "exact terms such as AWS Inspector and authentication" | query "How can I fix pairing failures with Lumo Buds?"; doc B "Lumo Buds Bluetooth pairing procedure and connection troubleshooting."; "exact terms such as Lumo Buds and pairing" | One doc wins on keywords, another on meaning |
| ″ documents A and C **(rev 2)** | A "STS AssumeRole validation fails with AccessDenied when the IAM role does not have sufficient permissions."; C "How to troubleshoot AccessDenied errors while assuming an AWS IAM role." | A "'Device not found' appears when the earbuds are still linked to another phone."; C "How to clear a 'Device not found' error on Lumo earbuds." | A shares no keyword with the question, so only vector search finds it; C shares one ("Lumo"), so BM25 returns B and C, as the guide's flow box says. Revision 2 wrongly said neither should share one **(rev 3)** |
| How hybrid works | "Authentication failures in AWS Inspector" | "Pairing failures with Lumo Buds" | |
| Query rewriting: example **(rev 3)** | User "Explain AWS Inspector integration.", then "What about its authentication?" → "How does authentication work in the AWS Inspector integration?" | User "Explain Lumo Buds Pro.", then "What about its pairing?" → "How does pairing work for Lumo Buds Pro?" | Only the follow-up is ambiguous; the rewrite names the product from the conversation |
| Another example | "How to troubleshoot AWS STS AssumeRole AccessDenied errors during AWS Inspector integration credential validation?" | "How to fix 'Device not found' when pairing Lumo Buds Pro after a firmware update?" | Rewrite adds the exact error text |
| Decomposition **(rev 3)** | "Explain how AWS Inspector authentication, vulnerability ingestion and vulnerability mapping work." → 3 sub-questions | "Explain how Lumo Buds Pro pairing, firmware updates and noise cancellation work." → "How does Lumo Buds Pro pairing work?", "How are firmware updates installed?", "How is noise cancellation set on Lumo Buds Pro?" | One question → three; each sub-question's top hit is its own section |
| Contextual retrieval | Doc "AWS Inspector Integration", Section 2 "Vulnerability Processing", chunk "Findings are retrieved using the ListFindings API." ("What kind of findings?") | Doc "Lumo Buds Pro User Guide", Section 2 "Battery and charging", chunk "A full charge takes about 90 minutes." ("Charge of which product?") | Chunk is meaningless without its source |
| ″ what the chunk is missing **(rev 2)** | "Which integration?", "Which AWS service?", "What kind of findings?", "What is the purpose of this API?" | "Which product?", "Which model?", "The earbuds or the case?", "Charged how?" | |
| ″ prefix | "This chunk is from the AWS Inspector integration documentation for ServiceNow Vulnerability Response. It describes how vulnerability findings are retrieved…" | "This chunk is from the Lumo Buds Pro user guide, in the Battery and charging section. It describes how long the earbuds take to charge." | |
| Visual: twin chunks | "Findings are retrieved using the ListFindings API." vs "…GetFindings API." — "nothing says which integration" | "A full charge takes about 90 minutes." (Buds Pro) vs "A full charge takes about 3 hours." (Speaker) — "nothing says which product" | Two near-identical chunks from different sources |
| Metadata vs context | `"source": "aws_inspector.pdf"`, `"section": "vulnerability_processing"` | `"source": "lumo_buds_pro_guide.pdf"`, `"section": "battery_and_charging"` | |
| Parent-child **(rev 3)** | 10-page AWS Inspector document; Parent 1 "Authentication" (children 1.1–1.3), Parent 2 "Vulnerability Processing"; query "How does AWS Inspector validate STS AssumeRole credentials?" → Child 1.2 → Parent 1 | 10-page Lumo Buds Pro user guide; Parent 1 "Pairing" (Pairing mode, Pairing errors, Automatic reconnection), Parent 2 "Battery and charging"; query "What does 'Device not found' mean when pairing Lumo Buds Pro?" → Child 1.2 → Parent 1 | The guide's steps name Child 1.2 and Parent Chunk 1, so the question stays in Parent 1 (the first draft moved it to Parent 2) |
| Visual: contextual-retrieval demo **(rev 2)** | preset "Validate AssumeRole"; checks "AccessDenied" (chunk 1.2) and "role ARN", "trust policy" (only chunk 1.3) | preset "Device not found"; checks "Device not found" (chunk 1.2) and "another phone", "forget" (only chunk 1.3); chunks from the Lumo Buds Pro and Lumo Speaker user guides | Same pattern: sibling-only facts need parent retrieval **(rev 3)** |
| Why not large chunks | "authentication, vulnerability processing, and CVSS mapping" in one chunk | "pairing, battery and warranty" in one chunk | Mixed topics blur the embedding |
| Metadata filters | `"integration": "AWS Inspector"`, `"category": "vulnerability"`; "Show me AWS Inspector vulnerability documentation." | `"product": "Lumo Buds Pro"`, `"category": "troubleshooting"`; "Show me Lumo Buds Pro troubleshooting documentation." | |
| ″ other fields **(rev 2)** | `"department": "security"`; "category = vulnerability" | `"department": "support"`; "category = troubleshooting" | |
| Common metadata fields | Source `aws_inspector.pdf`, Integration `AWS Inspector` | Source `lumo_buds_pro_guide.pdf`, Product `Lumo Buds Pro` | |
| Document parsing | "AWS Inspector technical specification"; heading "AWS Inspector Integration"; "The integration uses AWS STS AssumeRole to obtain temporary credentials."; diagram "AWS Credentials → STS Validation → ListFindings API" | “Lumo Buds Pro technical specification”; heading “Lumo Buds Pro Specifications”; section “Connectivity”: “The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.”; diagram “Open the case → Bluetooth pairing → Lumo app setup” **(rev 4)** | Headings, a table and a diagram |
| Parsing tables | `Plugin ID \| Severity` flattened to `Plugin ID Severity 10001 Critical 10002 High` | `Model \| Battery life` flattened to `Model Battery life LB-1 6 hours LB-PRO-2 8 hours` **(rev 4)** | A table that loses meaning when flattened |
| Parsed settings table **(rev 2)** | "Region → AWS region; Role ARN → IAM role; Access Key → AWS access key." | Headers “Action \| How to do it”: “Pairing mode → Hold both buttons for 3 seconds; Reset → Hold the case button for 10 seconds; Power off → Hold both buttons for 8 seconds.” **(rev 4)** | A two-column table the parser must keep as rows; two rows start “Hold both buttons”, so flat text can't tell which time is for pairing **(rev 4)** |
| Visual: parsing questions **(rev 2)** | "Which parameter holds the IAM role?", "What is the severity of plugin 10002?", "What comes after STS Validation?"; caption "If the table row “10002 \| High” is flattened…" | “Which Bluetooth version do the earbuds use?”, “How long do I hold both buttons to start pairing?”, “What is the battery life of LB-PRO-2?”, “What comes after Bluetooth pairing?”; OCR misreads “Lumo” → “Lurno” and “LB-1” → “LB-l”; caption “If the table row “LB-PRO-2 \| 8 hours” is flattened into “Model Battery life LB-1 6 hours LB-PRO-2 8 hours”, no embedding model can restore which battery life belongs to which model.” **(rev 4)** | Each question needs one structure that flat text loses: a table row, a table cell, a diagram arrow |
| §10 Together | Assistant for ServiceNow technical docs (Inspector, Tenable, Security Hub, mapping docs); query about AccessDenied; "Restrict the search to AWS Inspector documentation…" | Assistant for Lumo support docs (Buds, Phone, Speaker, warranty); query "How do I fix 'Device not found' when pairing Lumo Buds Pro?"; "Restrict the search to Lumo Buds documentation and the user's authorized documents." | |
| ″ intro and sources **(rev 2)** | "Suppose you're developing an AI assistant that answers questions from ServiceNow technical documentation."; "Tenable integration documentation." | "…from Lumo's support documentation."; "Lumo Speaker documentation." | |
| Visual: HyDE / expansion terms **(rev 3)** | "AWS authentication, IAM credentials, STS AssumeRole, access key, secret key, role ARN"; "How AssumeRole works" | "Bluetooth pairing, pairing mode, Device not found, forget device, reset earbuds, reconnect"; "How Bluetooth pairing works" | Expansion lifts recall from 1 to 3 of 3 relevant documents, as before |
| ″ note and preset label **(rev 2)** | "The short question matches anything that mentions AssumeRole…"; hybrid label "Inspector configuration" | "…anything that mentions pairing…"; "Buds Bluetooth setup" **(rev 3)** | |
| Visual: access-control demo | "Company B · Inspector export", "Company B · Inspector API keys", "Inspector admin key rotation" | “Company B · Buds Pro repair notes”, “Company B · Buds Pro price list”, “Buds Pro repair-centre admin guide”; the filter field becomes `product` in the column, toggle, formula and check **(rev 4)** | Documents another tenant must never see |
| Visual: error doc | "Error code TS-999: the Tenable scan import timed out. Retry the scheduled job." | "Error code E-1042: the speaker couldn't reach the Wi-Fi network. Restart the router and try again." | |
| Visual: BM25 and hybrid corpus **(rev 2)** | D4 and D6 = the AccessDenied documents A and C, D5 = document B, D8 "The vprv1_risk_score field stores the calculated risk score of a vulnerable item."; presets "What does vprv1_risk_score represent?" and "How can I resolve authentication failures in AWS Inspector?" | D4 and D6 = the new documents A and C, D5 = the new document B, D8 "The anc_level setting stores the noise-cancellation strength from 0 to 10."; presets "What does anc_level represent?" and "How can I fix pairing failures with Lumo Buds?" | BM25 runs live, so re-run it: the exact-ID and field-name presets must still rank D7 and D8 first; the hand-set vector scores stay with their slots |

### #5 RAG optimization — independent examples per section

Exact strings for the whole guide and its visual: § B3 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| Knowledge graph **(rev 2)** | "Alex works at Northwind Labs. Northwind Labs develops ServiceNow applications. ServiceNow applications integrate with AWS Security Hub." | “Nora Quinn wrote the novel *Silent Harbor*. *Silent Harbor* was adapted into a movie called *Low Tide*. *Low Tide* won the Audience Award at the Lisbon Film Festival.” **(rev 4)** | 3 hops; the bridge sentence shares **no words** with the question (the first draft's "the film *Low Tide*" shared "film", and "Best Score" read like a retrieval score) |
| Question | "How is Alex indirectly connected to AWS Security Hub?" | “How is Nora Quinn indirectly connected to the Lisbon Film Festival?” **(rev 4)** |  |
| Entities / triples | Alex → Person, Northwind Labs → Organization; `WORKS_AT`, `DEVELOPS`, `INTEGRATES_WITH` | Nora Quinn → Person, Silent Harbor → Novel (the guide lists two entities); `WROTE`, `ADAPTED_INTO`, `WON_AWARD_AT` **(rev 4)** |  |
| Search strategies | "Who works on AWS Security Hub?" → Local; "What does the AWS Inspector integration do?" → Basic | “Which movies are based on Nora Quinn's novels?” → Local; “What is *Silent Harbor* about?” → Basic **(rev 4)** |  |
| ″ DRIFT **(rev 2)** | "How does a particular employee's work connect to broader technology initiatives?" → DRIFT | "How does one writer's work connect to wider trends in festival movies?" → DRIFT | All four search types keep an example |
| Visual: global search | "What are the major technologies used across our organization?" | "What themes are common across the festival's award-winning films?" | Whole-corpus question |
| Communities and labels **(rev 2)** | "Community A: Employees and organizations.", "Community B: Products and technologies.", "Community C: Security integrations."; node types Person, Organization, Product, "Security service"; legend "A · employees & organizations", "B · products & technologies", "C · security integrations" | "Community A: Writers and books.", "Community B: Movies.", "Community C: Festivals and awards."; node types Person, Novel, Movie, Film festival; legend "A · writers & books", "B · movies", "C · festivals & awards" | One community per link in the chain |
| Agentic RAG task **(rev 2)** | "Compare AWS Inspector and Tenable vulnerability findings and identify which vulnerabilities exist in both systems." | "Compare TelcoOne's and Wavelink's roaming plans and list the countries where both plans include roaming at no extra cost." | Two sources, extract IDs from each, intersect |
| ″ steps | search Inspector, search Tenable, check for vulnerability identifiers, extract CVE IDs | search TelcoOne, search Wavelink, check results contain country lists, extract country names | |
| ″ visual | Inspector: CVE‑A, CVE‑B, CVE‑C; Tenable first returns "only a product overview — no vulnerability identifiers" → rewrite "Tenable scan results CVE IDs"; answer "CVE‑B and CVE‑C appear in both" | TelcoOne: Spain, France, Italy; Wavelink first returns "only a marketing page — no country list" → rewrite "Wavelink roaming country list"; Wavelink: France, Italy, Portugal; answer "France and Italy are in both" | Second source is missing at first, so the agent must retry |
| ″ visual notes **(rev 2)** | "CVE IDs are illustrative placeholders."; `set(inspector) & set(tenable)` | "Country lists are illustrative."; `set(telcoone) & set(wavelink)` | |
| ″ visual, word map **(rev 2)** | Inspector, Tenable; "CVE identifiers", "CVE IDs", "vulnerability identifiers"; CVE-A, CVE-B, CVE-C, CVE-D; "product overview" | TelcoOne, Wavelink; "country lists" for all three; Spain, France, Italy, Portugal; "marketing page" | Apply to every step, check and note of the agentic visual, e.g. "No country list for Wavelink → rewrite the query." |
| Recall@K query | "How does AWS Inspector identify vulnerable container images?" | "How do noise-cancelling headphones block outside sound?" | Documents A–J stay abstract; 3 of 5 still retrieved |
| MRR | "What is the process for creating a new AWS Inspector integration?"; ranks: General AWS docs (No), Security Hub configuration (No), Inspector integration guide (Yes), credentials doc (Yes), troubleshooting (Yes) | "How do I reset my account password?"; ranks: General account overview (No), Two-factor authentication setup (No), Reset your password (Yes), Account recovery options (Yes), Sign-in troubleshooting (Yes) | First relevant at rank 3, so RR = 0.333 is unchanged |
| nDCG **(rev 2)** | "Explain AWS Inspector container vulnerability scanning."; A container scanning (3), B Inspector generally (2), C container images briefly (1), D unrelated AWS services (0), E AWS vulnerability management (2) | "Explain how to cook rice on the stove."; A step-by-step stovetop rice guide (3), B rice varieties and how to cook them (2), C weeknight dinner ideas that mention rice once (1), D an unrelated chocolate-cake recipe (0), E cooking grains: rice, quinoa and oats (2) | Same grades in the same order, so DCG/nDCG are unchanged; change the guide text and the metrics visual's labels together. Rice replaces the first draft's sourdough starter, which many readers have never made |
| §11 Complex question | "Explain the AWS Inspector integration architecture, including authentication, finding retrieval, vulnerability mapping, and synchronization." | "Explain how returning an online order works, including eligibility, sending the item back, refund timing and store credit." | Four parts, so recall matters |
| Evaluation dataset + Ragas code | Q "What is AWS Inspector?"; contexts "AWS Inspector scans workloads for vulnerabilities.", "AWS Inspector integrates with Security Hub."; response "AWS Inspector identifies vulnerabilities in workloads."; reference "…and can integrate with Security Hub." | Q “What is photosynthesis?”; contexts “Photosynthesis converts light energy into chemical energy.”, “Photosynthesis takes place in chloroplasts.”; response “Photosynthesis converts light energy into chemical energy.”; reference “…and takes place in chloroplasts.” Second sample: “How do plants take in water?”, with context, response and reference “Plants take in water through their roots.” Intro: “…answers questions from a biology textbook.” **(rev 4)** | Both facts are in the retrieved contexts, so context recall stays full; the first response leaves one out, so that answer is incomplete. The second sample is fully correct, as before (earlier drafts called this “partial recall”) **(rev 4)** |

### #7 Agent fundamentals — Brightline Air rebooking agent

Exact strings for the big-picture and planning rows: [example-adaptation-exact.md](example-adaptation-exact.md) § A3. **(rev 3)**

Exact strings for the whole guide and its visual, with the corrected timetable: § B4 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 1. Big picture | "investigate a ServiceNow vulnerability incident"; "Investigate vulnerability INC10045, identify its affected CI, check whether a fix is available, and prepare a remediation recommendation." | "help a traveler whose flight was cancelled"; "Look into booking BK‑10045, find the cancelled flight, check whether a later flight has free seats, and prepare a rebooking recommendation." | Retrieve → identify → check availability → recommend |
| ″ steps | Retrieve incident details; query vulnerability records; search remediation information | Retrieve booking details; check flight status; search later flights | |
| ″ other lines **(rev 2)** | "A normal LLM might explain how to investigate the incident."; "Retrieve the incident details."; "Identify the affected configuration item." | "A normal LLM might explain how to rebook a cancelled flight."; "Retrieve the booking details."; "Identify the cancelled flight." | Removes the configuration-item idea behind "CI" |
| Tool calling | "Create a ServiceNow incident." | "Rebook a passenger on another flight." | A write action |
| Types of tools | Business systems: ServiceNow, Jira | Business systems: booking system, CRM | |
| ReAct practical example | "Find the latest vulnerability information for CVE-2025-12345 and check whether a patch is available." Think/Act/Observe: vulnerability database → CVE details → patch info → patch version | “Find the latest status of flight BL 482 and check whether a later flight has free seats.” Think/Act/Observe: flight-status API → “BL 482 is cancelled” → search later flights → “BL 486 at 12:40 has 4 free seats” **(rev 4)** | Two dependent lookups |
| Visual: ReAct **(rev 2)** | `search_vulnerability_db("CVE-2025-12345")`, `search_vendor_advisory(...)`; failure: "vendor advisory API keeps timing out" | `get_flight_status("BL 482")`, `search_flights(origin="Lisbon", destination="Amsterdam", after="10:15")`; preset “Flight and seats”; failure: “flight-search API keeps timing out” **(rev 4)** | Second tool can fail; city names rather than airport codes, and no reserved word `from` as an argument |
| Planning | Search vulnerability → check patch → if patch exists, retrieve instructions | Check flight status → search later flights → if a seat exists, hold it | Conditional plan |
| Planning vs execution | Search vulnerability database / call vulnerability API; identify affected CI / query ServiceNow; check patch / search vendor advisory | Look up booking / call bookings API; check the flight / call flight-status API; find a seat / call flight-search API | |
| Planning JSON | goal "Investigate vulnerability"; tasks "Fetch vulnerability details", "Identify affected CI", "Check remediation" | goal "Rebook cancelled passenger"; tasks "Fetch booking details", "Check flight status", "Find alternative flight" | |
| Context engineering / compaction **(rev 2)** | 30-minute vulnerability investigation; iterations: vulnerability info, CVSS score, patch version; FINDINGS: Severity Critical, Patch 4.2.1; pending: validate affected assets; "Do not assume that all affected assets have been patched." | 30-minute rebooking session; iterations: booking details, connecting flight, flight status, later flights, seat availability; FINDINGS: BL 482 Cancelled, Connection BL 911 to Oslo at 18:30, Later flights retrieved, Alternative BL 486 at 12:40 (4 seats); pending: check that BL 486 lands in time for BL 911; “Do not assume the passenger has accepted the new flight.” **(rev 4)** | Facts, completed steps, pending tasks, one rule that must survive; all five tracked facts map, at the same iterations **(rev 4)** |
| ″ intro **(rev 2)** | "Imagine an agent investigating a vulnerability." / "…for 30 minutes." | "Imagine an agent handling a cancelled flight." / "…for 30 minutes." | |
| Compaction JSON **(rev 2)** | `"findings": {"severity": "Critical", "patch_version": "4.2.1"}`, "Validate affected assets" | `"findings": {"flight_status": "Cancelled", "alternative": "BL 486 12:40"}`, “Check connecting flight BL 911” **(rev 4)** |  |
| §11 Project | "AI Vulnerability Investigation Agent… identify affected assets, find remediation options, prepare a report"; tools "vulnerability and asset APIs" | "AI Rebooking Agent… find affected flights, find alternatives, prepare a recommendation"; tools "booking and flight APIs" | |
| Visual: scene text **(rev 2)** | summary "Step through the guide’s vulnerability-investigation agent…"; "investigate a CVE"; "vuln + asset APIs"; "Notes → artifacts/cve-2025-12345.md"; "Constraint: don’t assume assets are patched" | “…the guide’s flight-rebooking agent…”; “rebook a flight” (“rebook a cancelled flight” overflows its box); “booking + flight APIs”; “Notes → artifacts/bk-10045.md”; “Constraint: don’t assume the passenger accepted the new flight” **(rev 4)** |  |
| Visual, word map **(rev 2)** | CVE-2025-12345; "patch", "vendor patch exists", "patch version 4.2.1"; "vulnerability or asset API"; preset "CVE patch check"; "investigate a vulnerability" | booking BK-10045 and flight BL 482; "a later flight with free seats", "later flight has seats", "BL 486 at 12:40 **(rev 4)**"; "booking or flight API"; "Flight and seat check"; "rebook a cancelled flight" | Apply to the ReAct, planning and compaction visuals, e.g. "TASK: Rebook booking BK-10045." and "…say the seat availability is unknown." |
| Generic words kept | "findings" in LangGraph state (`findings: list`) | unchanged (now means "facts the agent found") | |
| ″ **(rev 2)** | "System + security rules", "Security consideration:" | unchanged: the agent's own rules, not the scenario | |

### #8 Advanced agent architectures — ShopRight refund-claim system

Exact strings for the approval reviewer and stop conditions: [example-adaptation-exact.md](example-adaptation-exact.md) § A4. **(rev 3)**

Exact strings for the guide text and code, one claim throughout: § B10 in [example-adaptation-exact.md](example-adaptation-exact.md). Exact strings for the whole visual, with labels that fit: § B5 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| Running example | "AI-powered security vulnerability analysis system that receives vulnerability findings, investigates them, prioritizes risks, and generates remediation recommendations" | "AI-powered refund-claim system that receives customer claims, investigates them, checks eligibility and fraud risk, and recommends a resolution" | |
| Agents | Research (investigates vulnerabilities), Risk Assessment (severity & business impact), Remediation (recommends fixes), Asset agent | Research (gathers order and delivery details), Risk Assessment (eligibility & fraud risk), Resolution (recommends refund or replacement), Customer agent (order history) | Specialists hand off in sequence |
| Handoff example | "Analyze CVE-2026-12345 and recommend how to fix it." | "Review claim CLM‑2026‑12345 and recommend how to resolve it." | |
| Handoff vs tool | Fetch CVE details using an API / transfer analysis to a security specialist agent | Fetch order details using an API / transfer the claim to a fraud-review agent | |
| Orchestrator-worker | 100 vulnerabilities in 4 batches of 25 | 100 claims in 4 batches of 25 | Same numbers |
| When to use | "Security vulnerability analysis" | "Bulk claim review" | |
| State | `cve_id`, `research_result` {description "Remote code execution vulnerability", affected_version "1.2.0"}, `risk_score` 9.8, `remediation` "Upgrade to version 1.2.1" | `claim_id` "CLM-2026-12345", `research_result` {description "Blender arrived broken", order_total 49.99}, `risk_score` 0.08 (low fraud risk), `resolution` "Refund €49.99" | Fields fill in stage by stage |
| Checkpoint | 1,000 vulnerabilities; research 400, risk 300, remediation not started | 1,000 claims; research 400, risk 300, resolution not started | Same numbers |
| Checkpointer vs Store | completed analysis steps / preferred vulnerability report format | completed claim-review steps / preferred claim-report format **(rev 4)** |  |
| HITL real-world | "ServiceNow vulnerability remediation… recommends upgrading a production server" | "High-value refunds… recommends refunding a €780 order" (over the €500 limit); in the visual this is claim `CLM-2026-12398` **(rev 4)** | Irreversible, costly action that needs approval |
| HITL code | `"question": "Approve production remediation?"` | `"question": "Approve refund over €500?"` | |
| HITL reviewer **(rev 2)** | "A security administrator reviews the recommendation."; visual "Security administrator" | "A support manager reviews the recommendation."; "Support manager" | |
| Stop conditions | "Vulnerability report completed", "CVE API unavailable", "Admin rejects remediation" | "Claim decision completed", "Orders API unavailable", "Manager rejects refund"; "Insufficient evidence to decide the claim", "Unauthorized refund" **(rev 4)** |  |
| Failures / fallback **(rev 2)** | "CVE API takes too long"; `primary_cve_api()` / `secondary_cve_api()` | "Orders API takes too long"; `primary_orders_api()` / `backup_orders_api()` | "Backup", not the database term "replica" |
| Checkpoint recovery | Fetch vulnerability data ✓, Research ✓, Generate remediation ✗ | Fetch claim data ✓, Research ✓, Generate resolution ✗ | |
| Idempotency | `create_remediation_ticket(idempotency_key="CVE-2026-12345-PROD-101")` | `issue_refund(idempotency_key="CLM-2026-12345-REFUND-1")`; the update example `update_ticket_status(ticket_id="INC-101", …)` becomes `update_claim_status(claim_id="CLM-2026-12345", status="In Review")` **(rev 4)** | Retrying must not pay twice |
| LangGraph | nodes `remediation`, route `"remediate"`; "risk assessment determines whether remediation is necessary" | nodes `resolution`, route `"resolve"`; "risk assessment decides whether the claim can be resolved automatically" | |
| §8 Architecture | "AI-powered vulnerability analysis and remediation system… receives findings from a security platform"; Research/Risk/Asset/Remediation agents; `VulnerabilityState` (cve_id, asset_context, remediation_plan) | "AI-powered refund-claim system… receives claims from the help center"; Research/Risk/Customer/Resolution agents; `ClaimState` (claim_id, customer_context, resolution_plan) |  |
| ″ intro and diagram **(rev 2)** | "For example, imagine a security analysis system:"; diagram "User / Security Platform", "Research Agent  Risk Agent   Asset Agent" | "For example, imagine a refund-claim system:"; "Customer / Help center", "Research Agent  Risk Agent  Customer Agent" |  |
| Visual strings | "CVE findings", "A finding arrives", `fetch_cve()`, "CVE API tool", "Remote code execution vulnerability", "Remediation, then safety validation" | "New claims", "A claim arrives", `fetch_order()`, "Orders API tool", "Blender arrived broken", "Resolution, then policy check" | |
| Visual strings, continued **(rev 2)** | "Illustrative timings: 6 s per finding…"; "Risk Assessment scores the finding"; "…the secondary CVE API answered instead." | "…6 s per claim…"; "Risk Assessment scores the claim"; "…the backup orders API answered instead." | |
| Visual, word map **(rev 2)** | "vulnerability details"; "severity & impact", "severity and business impact"; "Research vulnerability"; "finding" | Diagram boxes: “order details”, “eligibility & fraud”, “suggests a refund” (the longer “order and delivery details”, “eligibility & fraud risk” and “suggests a resolution” overflow); sentences: “eligibility and fraud risk”; “Research claim”; “claim” **(rev 4)** | Apply across the handoff, orchestrator and HITL visuals |

### #9 MCP and agent communication — GitHub Issues + Riverside Library

Exact strings for 2.2 and the computer-use rows: [example-adaptation-exact.md](example-adaptation-exact.md) § A3 and § A5. **(rev 3)**

Exact strings for sections 1–6 (text, code and their scenes): § B11 in [example-adaptation-exact.md](example-adaptation-exact.md). Exact strings for §2.3, §7, the end-to-end and A2A scenes: § B6 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 1.x MCP basics | Jira to create issues; "Find all open security vulnerabilities assigned to me in Jira."; `search_jira_issues`; returns "vulnerability records"; `"type": "Vulnerability"`; "Found 12 open vulnerabilities." | “Google Calendar to create events” and a Google Calendar row in the §1.3 table, because GitHub is already in both lists **(rev 4)**; "Find all open bugs assigned to me in GitHub."; `search_github_issues`; returns "the matching issues"; `"label": "bug"`; "Found 12 open bugs." | A familiar third-party ticket system behind an MCP server |
| 2.1 Client | "Jira MCP server", "Jira connection" | “Slack MCP server”, “Slack connection”, “Slack Server”: GitHub is already the first of the three clients **(rev 4)** |  |
| 2.2 Custom server | "a custom MCP server for your ServiceNow environment"; `get_vulnerability`, `search_vulnerabilities`, `update_vit_status` | "a custom MCP server for your library system"; `get_book`, `search_books`, `update_loan_status` | Read, search, write |
| ″ capability list **(rev 2)** | "Retrieve a vulnerability", "Retrieve configuration item details", "Update vulnerability item status"; "Instead of asking an LLM to understand your entire ServiceNow backend…" | "Retrieve a book", "Retrieve member details", "Update loan status"; "…your entire library system…" | Also removes the second configuration-item use, which the first draft missed |
| 2.3 Server code | `FastMCP("ServiceNow Assistant")`; `get_vulnerability` → {id, severity "Critical", status "Open", source "AWS Inspector"}; `calculate_risk_score(severity, exposure)` with severity scores 10/8/5/2 | `FastMCP("Library Assistant")`; `get_book(book_id)` → {id, title "The Glass Orchard **(rev 4)**", status "On loan", due "2026-03-14"}; `calculate_late_fee(membership, days_late)` with daily rates Standard 0.25 / Student 0.10 / Senior 0.10 / Staff 0.0 | One lookup tool, one calculation tool |
| 2.4 Client code **(rev 2)** | `args=["servicenow_server.py"]`, `"get_vulnerability"`, `"vulnerability_id": "VUL12345"`; one ServiceNow MCP server for many assistants | `args=["library_server.py"]`, `"get_book"`, `"book_id": "BOOK-12345"`; one library MCP server for many assistants | |
| 3.1 Tools | "Create a Jira ticket", "Update a vulnerability status", `create_vulnerability(title, severity)` "Call ServiceNow API here" | "Create a GitHub issue", "Update a loan status", `add_book(title, author)` "Call the library API here" | |
| 3.2 Resources | `servicenow://vulnerabilities/schema`; "Table: sn_vul_vulnerable_item" (number, severity, state, first_found, last_found); "Explain how our vulnerability mapping works." | `library://books/schema`; "Table: books" (isbn, title, author, status, due_date); "Explain how our book records are organized." **(rev 4)** | Read-only context |
| ″ explanation **(rev 2)** | "The AI could retrieve the ServiceNow vulnerability schema resource…"; "Use a resource to retrieve vulnerability schema information." | "…the library's book-schema resource…"; "Use a resource to retrieve book schema information." | |
| 3.3 Prompts | `analyze_vulnerability`, `review_vulnerability_mapping`, `generate_incident_summary`; template: severity, affected asset, remediation | `overdue_report`, `explain_late_fee` (for `explain_integration_error`), `review_catalog_entry`, `generate_monthly_summary`; template: books overdue, days late, fee owed, recommended action, effect on future borrowing **(rev 4)** | Reusable prompt templates |
| 3.4 Tools vs resources vs prompts | "Analyze the critical vulnerabilities in my ServiceNow instance and generate a report." | "Analyze the overdue loans in our library system and generate a report." | Uses all three |
| 4.3–4.6 A2A | "Search Jira tickets" vs "Ask a security agent to review code"; agent card "Finds vulnerabilities in source code"; "review this Python API for SQL injection vulnerabilities" | "Search GitHub issues" vs "Ask a code-review agent to review a pull request"; agent card "Reviews pull requests for bugs"; "review this Python function for bugs and missing error handling"; in §4.6 the agent's second MCP server reads the team's coding guidelines **(rev 4)** | Agent-to-agent delegation |
| 5.2 Tool calling vs computer use | Creating a Jira ticket via API vs via the Jira website | Creating a GitHub issue via API vs via the GitHub website | |
| 5.5 Computer use | "Log in to our ServiceNow development instance and find all open critical vulnerabilities."; "Navigate to Vulnerability module" | "Log in to the library's admin website and find all books overdue by more than 30 days."; "Navigate to Loans" | GUI-only workflow |
| ″ API or UI **(rev 2)** | "…doesn't require a dedicated ServiceNow API integration…"; "…if a stable and authorized ServiceNow API exists…" | "…a dedicated library API integration…"; "…if a stable and authorized library API exists…" | |
| 6.x Authorization | ServiceNow assistant with get/search/update/delete vulnerability + create_incident; developer reads, admin deletes; scopes `vulnerability:read/update/delete`, `incident:create` | Library assistant with get/search/update/delete book + create_loan; member reads, librarian also updates, administrator also deletes **(rev 4)**; scopes `books:read/update/delete`, `loans:create` | Least privilege per role |
| ″ code **(rev 2)** | `user.department == "Security"`; role `security_analyst`; scopes `vulnerability:update`, `vulnerability:delete`; "Can the agent delete an incident?" | ABAC rule `user.role == "librarian" AND record.branch == user.branch AND record.collection == "General"` **(rev 4)**; role `librarian`; scopes `books:update`, `books:delete`; "Can the agent delete a loan record?" |  |
| 6.6 Approval vs authorization | "delete a production vulnerability record" | "delete a book record from the catalog" |  |
| Enterprise example **(rev 2)** | "Enterprise Vulnerability Management AI Agent"; "Find critical vulnerabilities from AWS Inspector, analyze their risk, and update the corresponding ServiceNow records"; Inspector MCP + ServiceNow MCP + Security Agent (A2A) | “Library Operations AI Agent”; “Find loans overdue by more than 30 days, decide who needs a reminder, and update the corresponding member records”; Loans MCP + **Members MCP** + Reminder Agent (A2A). Members MCP both retrieves the matching member records and executes the update, as the ServiceNow server did (an “Email MCP” could do neither) **(rev 4)** | Two MCP servers plus one A2A agent; "Loans", not the library term "circulation" |
| MCP vs A2A vs computer-use table **(rev 2)** | "Connects to ServiceNow, GitHub, Jira"; "Delegates security analysis"; "Navigates ServiceNow UI" | “Connects to the loans and members systems”; “Delegates reminder decisions”; “Navigates the library website” (the table describes the §7 example) **(rev 4)** |  |
| Visual strings | "Inspector MCP", "ServiceNow MCP", "findings API", "vulnerable items", "Jira Assistant", "ServiceNow Assistant", `sn_vul_vulnerable_item` | “Loans MCP”, “Members MCP”, “loans API”, “Loans system”, “Members system”, “member records”, “GitHub Assistant”, “Library Assistant”, `books` **(rev 4)**; the server picker's fifth server is Google Calendar, and the three shown first are GitHub, PostgreSQL and Slack, as in §2.1 **(rev 4)** |  |
| Visual strings, continued **(rev 2)** | "An MCP client connects to the Inspector server"; "…the matching ServiceNow records…"; "…the server that writes to ServiceNow…"; "Read a ServiceNow schema"; "Open the Vulnerability module"; "ServiceNow · dev instance", `servicenow-dev.example.com/`; role `security_analyst`; summary "Follow the guide’s enterprise vulnerability-management example from user request to verified ServiceNow update." | “…connects to the Loans server”; “…the matching member records…”; “…the server that writes to the members system…”; “Read the book schema”; “Open the Loans page”; “Riverside Library · admin site” **(rev 3)**, `library-admin.example.com/`; role `librarian`; user subtitle “librarian”; “Follow the guide’s library-operations example from user request to verified member-record update.” **(rev 4)** |  |
| A2A and enterprise flow (guide and visual), word map **(rev 2)** | "Security Agent", "Security Review Agent", "Code Security Review", "Reviews security", "Reviews code for security issues", `code-security-review`, `security-agent.example.com`, "security report"; "The security agent analyses — using its own MCP server"; "Search Jira issues", "…called the Jira API…" | "Code Review Agent" (all three names), "Code Review", "Reviews code", "Reviews pull requests for bugs", `code-review`, `review-agent.example.com`, "review report"; "The reminder agent decides who needs a reminder — using its own MCP server"; "Search GitHub issues", "…called the GitHub API…" | Matches rows 4.3–4.6 and the enterprise example |
| Guide text, word map **(rev 2)** | Jira, "Jira ticket", "Jira API", "Jira Server", "Jira website"; "ServiceNow AI assistant", "ServiceNow records"; "vulnerability" records and tools; role "Security Analyst"; "Security Analysis Agent" | GitHub, "GitHub issue", "GitHub API", "GitHub MCP server", "GitHub website"; "library assistant", "loan records"; book and loan records and tools; role "Librarian"; "Reminder Agent" | Every remaining mention in sections 1–7; generic security text (prompt injection, "6. Security") stays |

### #11 LLM systems at scale (distributed-processing) — Bluebird Co. and support email

Exact strings for the whole guide and its visual: § B7 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 5.2 Async | "Find the security vulnerabilities affecting our cloud infrastructure." | “Find the customer complaints about late deliveries this month.” **(rev 4)** | One RAG query whose retrieval steps (vector search, BM25, metadata lookup) can run concurrently; a batch summary isn't one query **(rev 4)** |
| 6.1 Multi-tenancy | "Company A – Northwind Labs" | "Company A – Bluebird Co." | |
| 7.2 Fine-tuning | classify ServiceNow vulnerability records; `"input": "Critical vulnerability found on server"`, `"severity": "Critical"` | classify customer support emails into a standardized format; `"input": "My package arrived damaged"`, output `"issue": "Damaged item"`, `"category": "Delivery"`, `"priority": "P2"` **(rev 4)** | Consistent output format, with three output fields as before **(rev 4)** |
| 7.4 / 7.5 | RAG: "Security vulnerability intelligence"; fine-tuning: "ServiceNow vulnerability categorization" | RAG: “Product catalogs with prices that change daily.”; fine-tuning: “Support ticket categorization.” **(rev 4)** |  |
| 7.6 RAG + fine-tuning | "ServiceNow AI Vulnerability Assistant": understand vulnerability terminology, retrieve latest vulnerability information, remediation recommendations; "How should I remediate this CVE?" | “an AI customer-support assistant for an online store”: understand the store's product and order terminology, retrieve the latest return and delivery policies, recommend accurate resolutions; “How should I resolve this return request?” **(rev 4)** | Fine-tuning for style and terms, RAG for fresh facts. §7.4 already lists “HR policy assistants” as a pure-RAG example (the visual has that preset too), so this example uses customer support, which §7.4 and §7.5 name as a RAG and a fine-tuning example **(rev 4)** |
| §8 | "Perform vulnerability analysis." | "Perform document analysis." | |
| Visual strings | "How do we handle security incidents?", "ServiceNow vulnerability categorization", "ServiceNow AI Vulnerability Assistant" | “Support ticket categorization”, “Store support assistant”; tenant A “Bluebird Co.”; Company A's “Security runbook” becomes “IT security policy”, found by “What do I do if my laptop is stolen?” (“incidents” was the old scenario's word) **(rev 4)** |  |

### #12 Reliability and observability — QuickBite food-delivery assistant

Exact strings for section 3, idempotency (text, code and its demo): § B12 in [example-adaptation-exact.md](example-adaptation-exact.md). Exact strings for the tracing example, §7 and their scenes: § B8 in [example-adaptation-exact.md](example-adaptation-exact.md). Where they differ from the rows below, they win. **(rev 4)**

| Section | Original | Adapted | Must stay true |
|---|---|---|---|
| 3.1 Idempotency | "an AI agent that creates a ServiceNow incident"; API creates it, the response times out, retry | "an AI agent that places a food order on QuickBite"; the API places it, the response times out, retry | A side effect, a lost response, a retry |
| 3.2 Example | Incident INC1001 / INC1002 created — "One logical request created two incidents." | Order QB‑1001 / QB‑1002 placed — "One logical request placed two orders (and charged the card twice)." | |
| 3.3 Code | `"short_description": "Server vulnerability detected"`, `create_incident(payload, key)`, `servicenow.create_incident(payload)` | `"items": ["Margherita pizza"], "restaurant": "Pasta Place"`, `place_order(payload, key)`, `quickbite.place_order(payload)` | |
| 3.4 Which ops | Get incident details (natural); update incident state to Closed (can be); create incident (needs protection) | Get order details (natural); update order status to Cancelled (can be); place order (needs protection) | One of each kind |
| 4.5 Tracing | "Find all critical vulnerabilities in my AWS environment and create incidents for them."; Vulnerability Analysis Agent 6,000 ms, Incident Creation Tool 3,000 ms | “Re-order my usual Friday lunch and tell me when it arrives.”; Order History Agent 6,000 ms, **Menu Matching Agent 3,000 ms** (matches the usual order to today's menu; the LLM step that times out in the visual), Order Placement Tool 3,000 ms **(rev 4)** | Same timings; all four spans map, in a sensible order **(rev 4)** |
| ″ third span **(rev 2)** | "AWS Search Tool"; visual "AWS search tool" | "Restaurant Status Tool" (checks that Pasta Place is open); "Restaurant status tool" | Same timings |
| Visual strings, continued **(rev 2)** | title "Retry a “create incident” tool safely"; "Creating a ServiceNow incident changes the outside world. With an idempotency key, a retried call returns the existing incident instead of creating a duplicate."; "ServiceNow incidents for this one request" | "Retry a “place order” tool safely"; "Placing a QuickBite order changes the outside world and charges a card. With an idempotency key, a retried call returns the existing order instead of placing a duplicate."; "QuickBite orders for this one request" | |
| §7 Together | "investigate vulnerabilities, query internal knowledge, create ServiceNow incidents"; "Incident Agent", "ServiceNow tools", "Prevent duplicate incident creation" | “an AI assistant for QuickBite that can answer menu questions, check order history, and place orders”; “Re-order my usual Friday lunch”; “Order history analysis”; “Order Agent”, “QuickBite tools”, “Prevent duplicate orders” **(rev 4)** |  |
| Visual strings | "Incident agent", "ServiceNow tools", `create_incident(…)`, "INC1001, INC1002 and INC1003", "One logical request → one incident." | "Order agent", "QuickBite tools", `place_order(…)`, "QB‑1001, QB‑1002 and QB‑1003", "One logical request → one order." | |

## 4. Site-written pages

### Capstone — choose your own domain

Replace "Ask SecOps" with a project whose **shape** is fixed and whose **domain** the learner picks.
**Done (rev 5):** the capstone page has a domain switch (Ask Corner Shop by default, a course handbook,
a recipe collection), each with its own four questions and suggested data; the milestones use Ask
Corner Shop's tool names and say which names to use instead for the other domains.

- **The shape (fixed):** an assistant that (1) answers from a document collection with citations,
  (2) looks up live records through tools, and (3) performs one write action that needs approval.
- **Worked example shown by default — "Ask Corner Shop":**
  - "What's the return window for opened electronics?" (documents)
  - "Which of my orders shipped more than 5 days ago and still haven't arrived?" (records)
  - "What does error E-1042 on my Lumo Speaker mean?" (documents with an exact error code) **(rev 2)**
  - "Issue a refund for order A‑10293." *(write action — needs approval)*
- **Two alternative datasets offered:** a university course handbook (courses, enrolments, "drop a
  course" as the write action) or a recipe collection (recipes, pantry, "add to shopping list").
- **Replacements inside milestones:** `get_cvss(cve_id)` → `get_order(order_id)`; NVD/CISA documents →
  synthetic product manuals and policies; exact identifiers "CVE IDs" → "order numbers and error
  codes"; GraphRAG stretch "CVE → product → asset" → "product → part → supplier";
  `get_findings` → `get_orders`; `create_incident` → `issue_refund`; patch-policy resource →
  returns-policy resource; triage template → customer-reply template; "payments-api" → "order
  A‑10293".

### Primer — multi-turn memory demo

Replace the CVSS conversation with a general-knowledge one (facts to verify before publishing).
**Done (rev 5)**, in the demo and in its code sample; the answers are slightly longer than below and
were checked: 4.24 light-years is about 4.0 × 10¹³ km, about 75,000 years at 17 km/s.

| Turn | Question | Answer |
|---|---|---|
| 1 | What is a light-year? | The distance light travels in one year, about 9.46 trillion km. |
| 2 | How far is the nearest star after the Sun in those units? | Proxima Centauri is about 4.24 light-years away. |
| 3 | Could a spacecraft get there in my lifetime? | No. At Voyager 1's speed of about 17 km/s it would take roughly 75,000 years. |
| 4 | Summarise our chat in one sentence. | A light-year is about 9.46 trillion km, Proxima Centauri is 4.24 of them away, and today's spacecraft would need tens of thousands of years to reach it. |

Turns 2–3 only make sense with the earlier turns in context, which is the point of the demo.

## 5. Left unchanged

- **#14 Application and LLM security, #15 Agent security and governance:** security is the subject.
- **#13 Agent and production evaluations, #6 RAG evaluation, #18, #19:** the matches are "CI" =
  continuous integration and generic security wording, not the ServiceNow scenario.
- **#10, #16, #17:** no domain examples.
- **Generic security wording inside adapted guides** **(rev 2)**: #11's ticket category "Security issue" and upload
  "Internal security documentation", #3's "documentation belonging to the security team", and agents' own
  "security rules" are ordinary company or AI-safety wording, not the scenario.
- Anything already everyday (order-status chatbot, "The sky is…", users A/B/C, leave-policy chunks).

## 6. Found while drafting

- **Personal asides that name the original asker's work — done on the live site (rev 4):** #8's
  "*My recommendation:* … Your backend and ServiceNow integration experience…" and #9's "*My suggestion
  for your next hands-on project:* Build a ServiceNow Vulnerability Management AI Assistant…" (with its
  closing sentence) are in `hiddenAsides`. The #9 table row "Connect ServiceNow through MCP" is hidden
  by the new `hiddenRows` list, which leaves a row stub like a hidden section's. #13 §12 is hidden again
  as a whole section, so its orphaned "I'd organize it approximately like this:" and the folder tree
  no longer show on their own.
- **"CI" ambiguity disappears:** the configuration-item idea appears in #7 ("Identify the affected configuration item", abbreviated "CI") and #9 ("Retrieve configuration item details"); both are replaced **(rev 2)**.

## 7. Implementation checklist (per guide)

**Done (rev 5)**, in the order of decision 5 (guides first, then the capstone and primer). Each guide was
applied with `apply_examples.py`, rebuilt, and checked with `check_site.py --fidelity` in both views and
in Chrome (no old-scenario word in the clean view or the visual tab, all of them back in “Show original”,
no console errors) before the next one.

1. Add an `adapted` entry per block in `editorial.json` (slug, section, original text, adapted text,
   reason); the build refuses entries whose original text doesn't resolve.
2. Change the matching visual in `assets/js/viz/topics/<slug>.js` in the same commit.
3. Recompute or confirm every number (BM25 counts, RR, DCG/nDCG, Recall@K, timings, totals).
4. Run every adapted code block (MCP server and client, LangGraph snippets, Ragas example).
5. Scan the guide text and its visual for leftovers, case-insensitively:
   `ServiceNow|Inspector|Tenable|Security Hub|CVE|CVSS|INC\d|VIT|vulnerab|remediat|incident|patch|severity|finding|asset|IAM|STS|AssumeRole|AccessDenied|Role ARN|plugin|configuration item|Jira|AWS`.
   Review each match: AI-safety wording ("security rules", "prompt injection") and real tools the guide
   teaches (AWS SQS, Textract) stay. **(rev 2)**: the first pattern missed most of the rows added in revision 2.
6. `build_content.py`, `check_site.py --fidelity` (clean and original views), `a11y_check.py`.
7. Update the README, the home page and each guide's source note from "never rewritten" to "examples
   adapted for beginners; the original is one click away". The footer no longer carries this wording;
   it is only the copyright line now. **(rev 2)**
8. Add the "About the examples" notes (2a) and the example terms (2b), and update the glossary page's
   lead, which says every term is defined in the words of a guide. **(rev 2)**
9. Match adapted originals against the text after the build's name replacement (the guides say Alex and
   Northwind Labs); `check_names.py` counts its expected replacements in the raw shares, so those counts
   don't change. **(rev 2)**
10. Apply [example-adaptation-exact.md](example-adaptation-exact.md) exactly, then re-run its three checks: every original found, no old-scenario word in
    the affected areas, and the affected demos' outcomes unchanged. **(rev 3)**
11. Apply every row as a whole block, as [example-adaptation-exact.md](example-adaptation-exact.md) describes under “How to apply”: text rows by
    constant number, code rows by block id, visual rows by exact string and count, and reject any row
    that doesn't match. Find-and-replace breaks other blocks. Then re-run its checks, including the
    browser dry run (no console errors, no diagram label overflowing its box). **(rev 4)**

## 8. Decisions for you

All decided; the site follows 1–5 as written below. **(rev 5)**

1. **Adapt or annotate?** **Decided: adapt (2026-12-15).** Guides show the adapted examples, and “Show
   original” keeps the shared text one click away. This changes the original brief ("do not modify any of
   the contents") and the site's "never rewritten" promise, so that wording changes (checklist item 7).
   Annotating (example terms, "About the examples" notes, plain-language labels and a new capstone, with
   the guides as shared) was the alternative. **(rev 4)**
2. Approve the contexts per guide (or swap any of them).
3. GitHub as the familiar ticket system in #9 (a real product, but one every developer knows) — OK?
   *Reviewer: yes. GitHub publishes an official MCP server, so the example is realistic too.*
4. Capstone: "choose your own domain" with *Ask Corner Shop* as the worked example — OK?
5. Order of work: capstone and primer first, then #4 → #5 → #7 → #8 → #9 → #12 → #2 → #3 → #11 → #1.
