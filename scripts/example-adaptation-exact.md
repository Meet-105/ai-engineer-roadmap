# Example adaptation: exact replacements

Companion to [example-adaptation.md](example-adaptation.md). Status: **applied to the site** by `scripts/apply_examples.py`, which follows “How to apply” below; the clean view shows the replacements and “Show original” the shared text.

Every affected line with its exact original and its exact replacement. Where a row of the main plan
summarises the same lines, this file wins.

- **A1–A6 (revision 3, 257 rows):** the six gaps that revision 2 of the plan found.
- **B1–B12 (revision 4, 523 rows):** the rest of reviews 3 and 4: missing rows, visual code that
  depends on the old words, examples that contradicted themselves, and diagram labels that didn't
  fit. B10–B12 (184 rows) finish #8's guide text, #9 sections 1–6 and #12 section 3.
- **B13 (revision 5, 6 rows):** shared text outside the text and code blocks, found while applying
  the rows: two quiz strings and a diagram's tool list inside the guides' own rendering programs, and
  two web images of Jira pages next to #9's computer-use comparison.

**All ten adapted guides are now exact in full:** every text block, code block and visual line of the
old scenario has a row, in the guide text, its code blocks and its visual. What is deliberately left
is listed at the end, under “Left as they are”. Each group names its guide in a `###` line.

## How to apply: whole blocks only

Never apply these rows with find-and-replace: short originals such as `Inspector` or `AWS` also occur
inside other blocks, and some blocks repeat text that a larger block also contains. The apply script
should reject any row that doesn't match a whole block:

- **Text rows** name the guide constant(s) they replace. Set each listed constant to the replacement,
  and stop if its current value isn't exactly the original.
- **Code rows** name a code block by the start of its id. Replace the block's whole content, and stop
  if the content isn't exactly the original.
- **Visual rows** replace an exact string in `assets/js/viz/topics/<guide>.js` that occurs exactly as
  often as stated (once unless “× n”). Apply a file's rows in the order they appear here, checking
  each original against the file as already changed by the rows above it.
- **Program-text rows** (B13) replace one double-quoted string literal in the guide's rendering
  program, quotes included, that occurs exactly as often as stated. Only the literal's content may
  change: with every string literal blanked out, the program must be identical before and after.
- **Web-image rows** (B13) name an image by its resolution id. The adapted view hides it, and
  “Show original” brings it back.
- **Show original.** `scripts/apply_examples.py` records text, code, program-text and image rows in
  `scripts/editorial.json` (`adapted`). `content/topics/*.json` keeps the shared text: the clean view
  shows the replacements, and “Show original” the text exactly as shared. Visual rows change the
  site-written visual explainers in place.
- **Originals are the built text.** `content/topics/*.json` already contains the build's name
  replacement (Alex, Northwind Labs), and so do these originals.
- **Five headings change, and with them their anchors:**
  - #2 `13-real-world-example-build-an-ai-powered-vulnerability-assistant` →
    `13-real-world-example-build-an-ai-powered-customer-support-assistant`
  - #2 `ai-vulnerability-assistant` → `ai-customer-support-assistant`
  - #4 `aws-inspector-integration` → `lumo-buds-pro-specifications`
  - #8 `real-world-example-servicenow-vulnerability-remediation` →
    `real-world-example-high-value-refunds`
  - #9 `example-enterprise-vulnerability-management-ai-agent` → `example-library-operations-ai-agent`

  The build regenerates the index and search. Scene links match a heading by its opening words, so
  the #2 scene that links to “13. Real-world example” still works, and nothing else links to these
  anchors. A saved “continue reading” position in one of these sections opens the guide at the top.

## Verified on 2026-12-15 against the current guides and visuals

- All 786 originals occur exactly as listed and as often as listed. Applied in this file's order,
  each visual original still occurs as stated, and no text block or code block is replaced twice.
- **Revision 3 (A1–A6).** A scan of each area finds no word of the old scenario: all of #3; the #4
  sections and demos in A2; #7's big-picture and planning sections; “configuration item” or “CI”
  anywhere in #7 and #9; “administrator” anywhere in #8; #9's computer-use sections and demo; every
  scene title and summary in the 10 visuals. The demos behave as before (Python ports of their code):
  - **#4, 29 outcomes, all identical:** the BM25 ranking for each preset; the hybrid demo's BM25,
    vector and fused lists and metrics at k = 1, 10, 60 and 100; before and after results of all
    four query-rewriting techniques and of the wrong HyDE answer; and the chunk demo's top chunk, tie
    and fact checks with and without context and parent retrieval.
  - **#3 chunking:** the sentences keep their exact lengths, so fixed-size, overlap and semantic
    chunking match at every slider setting, and recursive chunking matches at every size from 130
    characters up, including the default 200/40. Below 130 the recursive splitter cuts between
    words, and since the words differ, its chunk count there can differ by a chunk or two.
  - **#9 computer use:** the filter still returns the same three of six rows.
- **Revision 4 (B1–B9).** No word of the old scenario is left in all of #1, #2, #4, #5, #7 and #11
  (text, code and visual), the #8 visual, #9's §7, server code, end-to-end and A2A scenes, or #12's
  tracing and §7 with their scenes. The scan ignores a reviewed list of generic wording, for example
  an agent's “findings” and “security rules”, the JavaScript state property `patch`, the #2 résumé
  example's “Alex”, and #11's own ticket category “Security”. The demos behave as before:
  - **#4 metadata filters:** all 48 combinations of user, filters, pre/post-filtering and tampered
    tenant return the same documents with the same reasons.
  - **#4 parsing:** each parser answers the same questions; both OCR misreads (“m” → “rn”, “1” → “l”)
    hit the text; the flat text is still the same page flattened.
  - **#2 validator:** free text fails to parse, JSON mode fails the schema, Structured Outputs passes,
    “Valid schema, wrong fact” fails only the fact check, “Break a business rule” only the rule.
  - **#5 agentic RAG:** the fixed pipeline and iteration limits 1–4 produce the same steps, and the
    evidence panel shows the same state at every step, including “marketing page only, no country
    list”, which replaces the `includes('Tenable')` check. GraphRAG: the bridge document shares no
    word with the question, and the other two do, so vector search still ranks the bridge last.
  - **#7:** the ReAct traces, the plan rows and their statuses, and context compaction (the five
    facts from iterations 2–5, at the same positions in each summary technique) are unchanged.
  - **#12 trace:** the same span timings and kinds with and without the injected failure, and every
    span id the code refers to still exists.
- **Revision 5 (B13).** Each program-text original occurs once in its guide's program, and with all
  replacements applied the program differs only inside those string literals. Both images are in
  #9's shared answer. The quiz questions now name RC64948419, the identifier #4's BM25 list uses
  since B1, and a QuickBite order placed twice, the story of #12 §3 since B12.
- **Revision 4 (B10–B12).** No word of the old scenario is left in any of the ten guides: a scan of
  all text, code and visual lines finds only what “Left as they are” lists. Every changed Python code
  block parses and runs like its original. Packages that aren't installed, such as `langgraph` and
  `mcp`, are stubbed, so this checks each block's names and shape, not the services. Two checks run
  the real code:
  - **#12 §3:** `place_order(payload, key)` against a fake store and API. The same key twice returns
    `QB-1001` both times, and a new key places `QB-1002`, exactly as the original returned `INC1001`
    and `INC1002`.
  - **#9 §6:** `authorize_tool` gives the same allow or deny decision for every role and tool
    (member for developer, librarian for security analyst, administrator unchanged), and the
    authorization demo's roles, tools, scopes and starting selection map one to one.
- **Browser dry run.** Every row was applied to a copy of the site with `/tmp/ex/apply_exact.py`
  (0 errors, 780 rows parsed). In Chrome, the guide and visual tabs of all 10 guides load
  without console or page errors. In the scenes' starting states 44 diagram labels change and none
  overflows its box: the tightest, “suggests a refund”, has 9.7 px to spare (the tightest label on the site
  today has 4.6 px). At 390 px wide no page scrolls sideways. The demos behave as on the real site:
  - **#12 idempotency:** in all 8 settings the copy shows as many orders as the real site shows
    incidents: one with the key (QB-1001 only), two without (QB-1001, QB-1002), and two when the retry
    uses a new key or the queue case has no atomic constraint.
  - **#9 authorization:** all 24 combinations of role, tool and token give the same outcome (executed,
    paused for the user, or blocked).
  - **#9 servers:** with the calendar server switched on, its labels fit (“Google Calendar server” has
    6.4 px to spare).
  - **#8, #9 and #12:** clicking every control in every scene (190 clicks) raises no errors, and no
    diagram label overflows in any state those clicks reach.

## A1. #3 Embeddings: the AWS IAM chain becomes SkyCast's API keys

### `embeddings-vector-databases-semantic-search`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 1. Bigger picture (constant 17) | `ServiceNow integration documentation.` | `SkyCast Weather API documentation.` |
| 1. Bigger picture (constant 19) | `"How do I authenticate with AWS Security Hub using an IAM role?"` | `"How does my app authenticate with SkyCast?"` |
| 1. Bigger picture (constant 21) | `"Configure cross-account access using an AssumeRole operation."` | `"Include your secret key in the X-API-Key header of every request."` |
| 1. Bigger picture (pipeline) (constant 26) | `"How do I authenticate using an IAM role?"` | `"How does my app authenticate with SkyCast?"` |
| 4.1 What is chunking? (constant 226) | `Imagine you have a 100-page PDF containing ServiceNow integration documentation.` | `Imagine you have a 100-page PDF containing the SkyCast developer guide.` |
| 4.1 What is chunking? (constant 231) | `"How do I validate AWS credentials?"` | `"How do I check that my API key works?"` |
| 4.1 What is chunking? (constant 233) | `AWS authentication.` | `API key authentication.` |
| 4.1 What is chunking? (constant 236) | `Vulnerability mappings.` | `Response fields.` |
| 4.1 What is chunking? (constant 242) | `AWS Integration Documentation` | `SkyCast Developer Guide` |
| 4.1 What is chunking? (constant 243) | `Authentication, configuration, API requests, mappings, error handling, etc.` | `Authentication, configuration, API requests, response fields, error handling, etc.` |
| 4.1 What is chunking? (constant 246) | `AWS authentication and IAM roles` | `API keys and authentication` |
| 4.1 What is chunking? (constant 250) | `Vulnerability field mappings` | `Response field reference` |
| 4.1 What is chunking? (constant 255) | `Now, when the user asks about AWS authentication, the retrieval system can find Chunk 1 rather than returning the entire document.` | `Now, when the user asks about API keys, the retrieval system can find Chunk 1 rather than returning the entire document.` |
| B. Chunking with overlap (constant 294) | `Imagine a paragraph explains an AWS authentication method, and the next paragraph explains how to configure it.` | `Imagine a paragraph explains how SkyCast authenticates requests, and the next paragraph explains how to set it up.` |
| 5.2 How does a vector database store information? (constant 388) | `source: AWS documentation` | `source: SkyCast documentation` |
| 5.2 How does a vector database store information? (constant 392) | `AWS authentication can be performed using IAM roles...` | `SkyCast authenticates every request with an API key...` |
| 5.5 What happens during vector search? (constant 451) | `"How do I configure AWS STS authentication?"` | `"How do I set up API key authentication?"` |
| 6.5 Performing similarity search (constant 519) | `"How do I authenticate using AWS IAM roles?"` | `"How does my app authenticate with SkyCast?"` |
| 11.2 Hybrid search (constant 870) | `"What is the error code AWS-403-ACCESS-DENIED?"` | `"What does error code SC-403-INVALID-KEY mean?"` |

**Code block: D. Semantic chunking** (block `4df9d2ae`)

Original:

```text
Paragraph 1: AWS authentication
Paragraph 2: IAM role configuration
Paragraph 3: Vulnerability mappings
Paragraph 4: Error handling
```

Replacement:

```text
Paragraph 1: API key authentication
Paragraph 2: API key setup
Paragraph 3: Response field reference
Paragraph 4: Error handling
```

**Code block: 4.5 Implementing chunking using Python** (block `95c66759`)

Original:

```text
from langchain_text_splitters import (
    RecursiveCharacterTextSplitter
)

text = """
AWS authentication can be performed using IAM roles.
The application assumes a role using STS.

The integration also supports access keys
and secret access keys.

Vulnerability findings are processed
using the ListFindings API.
"""

splitter = RecursiveCharacterTextSplitter(
    chunk_size=200,
    chunk_overlap=30
)

chunks = splitter.split_text(text)

for index, chunk in enumerate(chunks):
    print(f"Chunk {index + 1}:")
    print(chunk)
```

Replacement:

```text
from langchain_text_splitters import (
    RecursiveCharacterTextSplitter
)

text = """
SkyCast authenticates every request with an API key.
The application sends the key in a request header.

An account can create multiple keys
and revoke any of them later.

All forecasts are retrieved
using the GET /v1/forecast endpoint.
"""

splitter = RecursiveCharacterTextSplitter(
    chunk_size=200,
    chunk_overlap=30
)

chunks = splitter.split_text(text)

for index, chunk in enumerate(chunks):
    print(f"Chunk {index + 1}:")
    print(chunk)
```

**Code block: 4.5 Implementing chunking using Python (metadata)** (block `f4202e6a`)

Original:

```text
{
  "document_id": "aws-integration-001",
  "chunk_id": "chunk-001",
  "source": "AWS_Integration_Documentation.pdf",
  "section": "Authentication",
  "page": 12,
  "content": "AWS authentication can be performed using IAM roles..."
}
```

Replacement:

```text
{
  "document_id": "skycast-guide-001",
  "chunk_id": "chunk-001",
  "source": "SkyCast_Developer_Guide.pdf",
  "section": "Authentication",
  "page": 12,
  "content": "SkyCast authenticates every request with an API key..."
}
```

**Code block: 5.1 What is a vector database?** (block `f849e19b`)

Original:

```text
SELECT *
FROM documents
WHERE content LIKE '%AWS authentication%';
```

Replacement:

```text
SELECT *
FROM documents
WHERE content LIKE '%API key%';
```

**Code block: 5.5 What happens during vector search?** (block `f5e56fb7`)

Original:

```text
Top K = 5

1. AWS IAM role configuration
2. STS AssumeRole authentication
3. AWS credential validation
4. Cross-account access configuration
5. AWS Security Hub integration setup
```

Replacement:

```text
Top K = 5

1. API key setup
2. Sending the key in the X-API-Key header
3. Checking that your API key works
4. Sharing one API key across several apps
5. SkyCast webhook setup
```

**Code block: 6.4 Inserting embeddings** (block `a8e225f4`)

Original:

```text
INSERT INTO documents (
    content,
    embedding,
    metadata
)
VALUES (
    'AWS authentication using IAM roles',
    '[0.12, 0.45, 0.89, ...]',
    '{"source": "aws_docs"}'
);
```

Replacement:

```text
INSERT INTO documents (
    content,
    embedding,
    metadata
)
VALUES (
    'Authenticating with your API key',
    '[0.12, 0.45, 0.89, ...]',
    '{"source": "skycast_docs"}'
);
```

**Code block: 10.2 Document ingestion example** (block `2d656bb6`)

Original:

```text
from langchain_text_splitters import (
    RecursiveCharacterTextSplitter
)

document = """
AWS Security Hub integrates with external systems.

Authentication can be performed using AWS IAM roles.

The application uses STS AssumeRole
to obtain temporary credentials.

Vulnerability findings are retrieved
using the ListFindings API.
"""

splitter = RecursiveCharacterTextSplitter(
    chunk_size=300,
    chunk_overlap=50
)

chunks = splitter.split_text(document)

print(chunks)
```

Replacement:

```text
from langchain_text_splitters import (
    RecursiveCharacterTextSplitter
)

document = """
SkyCast sends weather alerts to registered webhooks.

Authentication is performed with an API key.

The application sends the key
in the X-API-Key header.

All forecasts are retrieved
using the GET /v1/forecast endpoint.
"""

splitter = RecursiveCharacterTextSplitter(
    chunk_size=300,
    chunk_overlap=50
)

chunks = splitter.split_text(document)

print(chunks)
```

**Code block: 10.3 Query and retrieval example** (block `0c65e8a1`)

Original:

```text
How does AWS authenticate using IAM roles?
```

Replacement:

```text
How does my app authenticate with SkyCast?
```

**Code block: 10.3 Query and retrieval example** (block `1741d4cd`)

Original:

```text
query = "How does AWS authenticate using IAM roles?"

response = client.embeddings.create(
    model="text-embedding-3-small",
    input=query
)

query_embedding = response.data[0].embedding
```

Replacement:

```text
query = "How does my app authenticate with SkyCast?"

response = client.embeddings.create(
    model="text-embedding-3-small",
    input=query
)

query_embedding = response.data[0].embedding
```

**Code block: 10.3 Query and retrieval example (prompt)** (block `eb55251c`)

Original:

```text
You are a technical assistant.

Answer the user's question using
only the provided context.

Context:
AWS authentication can be performed
using IAM roles.

The application uses STS AssumeRole
to obtain temporary credentials.

Question:
How does AWS authenticate using IAM roles?

Answer:
```

Replacement:

```text
You are a technical assistant.

Answer the user's question using
only the provided context.

Context:
Authentication is performed
with an API key.

The application sends the key
in the X-API-Key header.

Question:
How does my app authenticate with SkyCast?

Answer:
```

**Visual** (`assets/js/viz/topics/embeddings-vector-databases-semantic-search.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: mini RAG system | `sub: '“How does AWS…”'` | `sub: '“How does my app…”'` |
| Visual: mini RAG system | `Process B runs for every question: “How does AWS authenticate using IAM roles?”` | `Process B runs for every question: “How does my app authenticate with SkyCast?”` |
| Visual: chunking demo | `{ t: 'AWS authentication can be performed using IAM roles.', topic: 'Authentication' }` | `{ t: 'SkyCast authenticates every request with an API key.', topic: 'Authentication' }` |
| Visual: chunking demo | `{ t: 'The application assumes a role using STS and receives temporary credentials.', topic: 'Authentication' }` | `{ t: 'The application sends the key in an X-API-Key header and receives JSON data.', topic: 'Authentication' }` |
| Visual: chunking demo | `{ t: 'The integration also supports access keys and secret access keys.', topic: 'Authentication' }` | `{ t: 'An account can create multiple keys and revoke any of them later.', topic: 'Authentication' }` |
| Visual: chunking demo | `{ t: 'Credentials are validated before the first sync.', topic: 'Authentication' }` | `{ t: 'Keys are checked before the first forecast call.', topic: 'Authentication' }` |
| Visual: chunking demo | `{ t: 'Each request is signed with the temporary credentials.', topic: 'API configuration' }` | `{ t: 'Any request must use HTTPS; plain HTTP is not allowed.', topic: 'API configuration' }` |
| Visual: chunking demo | `{ t: 'Vulnerability findings are processed using the ListFindings API.', topic: 'Field mappings' }` | `{ t: 'All forecasts are retrieved using the GET /v1/forecast endpoint.', topic: 'Response fields' }` |
| Visual: chunking demo | `{ t: 'Each finding is mapped to a vulnerable item.', topic: 'Field mappings' }` | `{ t: 'Every forecast has temperature and rainfall.', topic: 'Response fields' }` |
| Visual: chunking demo | `{ t: 'If a request fails with AccessDenied, check the role’s trust policy and permissions.', topic: 'Error handling' }` | `{ t: 'If a request fails with SC-403-INVALID-KEY, check that your API key is still active.', topic: 'Error handling' }` |
| Visual: chunking demo | `panelTitle('file-text', 'AWS integration documentation')` | `panelTitle('file-text', 'SkyCast developer guide')` |
| Visual: pgvector demo | `content: 'AWS authentication using IAM roles', dept: 'security', source: 'aws_docs'` | `content: 'Authenticating with your API key', dept: 'security', source: 'skycast_docs'` |
| Visual: pgvector demo | `content: 'STS AssumeRole returns temporary credentials', dept: 'security', source: 'aws_docs'` | `content: 'API keys are sent in the X-API-Key header', dept: 'security', source: 'skycast_docs'` |
| Visual: pgvector demo | `content: 'Cross-account access configuration', dept: 'platform'` | `content: 'Sharing one API key across several apps', dept: 'platform'` |
| Visual: pgvector demo | `content: 'AWS credential validation', dept: 'security', source: 'aws_docs'` | `content: 'Checking that your API key works', dept: 'security', source: 'skycast_docs'` |
| Visual: pgvector demo | `content: 'Vulnerability field mappings', dept: 'security', source: 'servicenow_docs'` | `content: 'Rate limits and HTTP 429', dept: 'security', source: 'skycast_docs'` |
| Visual: pgvector demo | `content: 'Security Hub integration setup', dept: 'security', source: 'aws_docs'` | `content: 'Verifying webhook signatures', dept: 'security', source: 'skycast_docs'` |
| Visual: pgvector demo | `“How do I authenticate using AWS IAM roles?” embedded as` | `“How does my app authenticate with SkyCast?” embedded as` |

## A2. #4 Advanced RAG: the AccessDenied documents and the BM25 document set

### `advanced-rag-concepts`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| BM25: understand it with an example (constant 44) | `AWS Inspector integration configuration and authentication` | `Lumo Buds Pro pairing and Bluetooth setup` |
| BM25: understand it with an example (constant 46) | `AWS Security Hub vulnerability findings` | `Lumo Phone X battery troubleshooting` |
| BM25: understand it with an example (constant 48) | `Configuring Tenable integration in ServiceNow` | `Speaker Bluetooth setup guide` |
| BM25: understand it with an example (query) (constant 50) | `AWS Inspector integration configuration` | `Lumo Buds Bluetooth setup` |
| BM25: understand it with an example (constant 55) | `D1 contains AWS, Inspector, integration, and configuration.` | `D1 contains Lumo, Buds, Bluetooth, and setup.` |
| BM25: understand it with an example (constant 56) | `D2 contains AWS and Security Hub.` | `D2 contains Lumo and Phone X.` |
| BM25: understand it with an example (constant 57) | `D3 contains integration and configuration.` | `D3 contains Bluetooth and setup.` |
| BM25: understand it with an example (constant 63) | `AWS appears in 100 documents.` | `Lumo appears in 100 documents.` |
| BM25: understand it with an example (constant 64) | `Inspector appears in 5 documents.` | `Buds appears in 5 documents.` |
| BM25: understand it with an example (constant 65) | `Authentication appears in 2 documents.` | `Pairing appears in 2 documents.` |
| BM25: understand it with an example ("The word … is more distinctive than …") (constant 67) | `Inspector` | `Buds` |
| BM25: understand it with an example ("The word … is more distinctive than …") (constant 69) | `AWS` | `Lumo` |
| BM25: understand it with an example (constant 74) | `Document A: 100 words, containing Inspector 5 times.` | `Document A: 100 words, containing Buds 5 times.` |
| BM25: understand it with an example (constant 75) | `Document B: 5,000 words, containing Inspector 5 times.` | `Document B: 5,000 words, containing Buds 5 times.` |
| When is BM25 useful? (constant 110) | `TS-999` | `E-1042` |
| When is BM25 useful? (constant 113) | `STRY64948419` | `RC64948419` |
| When is BM25 useful? (constant 116) | `vprv1_risk_score` | `anc_level` |
| When is BM25 useful? (constant 119) | `TenableCSComputeVulnerabilitiesProcessor` | `LumoPairingRetryHandler` |
| What is hybrid search? (constant 157) | `How can I resolve authentication failures in AWS Inspector?` | `How can I fix pairing failures with Lumo Buds?` |
| What is hybrid search? (document A) (constant 160) | `"STS AssumeRole validation fails with AccessDenied when the IAM role does not have sufficient permissions."` | `"'Device not found' appears when the earbuds are still linked to another phone."` |
| What is hybrid search? (document B) (constant 162) | `"AWS Inspector authentication configuration and credential validation procedure."` | `"Lumo Buds Bluetooth pairing procedure and connection troubleshooting."` |
| What is hybrid search? (document C) (constant 164) | `"How to troubleshoot AccessDenied errors while assuming an AWS IAM role."` | `"How to clear a 'Device not found' error on Lumo earbuds."` |
| What is hybrid search? (constant 166) | `BM25 might identify B because it contains exact terms such as AWS Inspector and authentication.` | `BM25 might identify B because it contains exact terms such as Lumo Buds and pairing.` |
| How hybrid search works (constant 170) | `Authentication failures in AWS Inspector` | `Pairing failures with Lumo Buds` |
| Query rewriting: example (constant 236) | `User: "Explain AWS Inspector integration."` | `User: "Explain Lumo Buds Pro."` |
| Query rewriting: example (constant 237) | `Assistant: Explains the integration.` | `Assistant: Explains the earbuds.` |
| Query rewriting: example (constant 238) | `User: "What about its authentication?"` | `User: "What about its pairing?"` |
| Query rewriting: example (constant 244) | `How does authentication work in the AWS Inspector integration?` | `How does pairing work for Lumo Buds Pro?` |
| Query rewriting: another example (constant 248) | `How to fix the AccessDenied issue?` | `How to fix the Device not found issue?` |
| Query rewriting: another example (constant 250) | `How to troubleshoot AWS STS AssumeRole AccessDenied errors during AWS Inspector integration credential validation?` | `How to fix 'Device not found' when pairing Lumo Buds Pro after a firmware update?` |
| Common query rewriting techniques (expansion) (constant 258) | `AWS authentication` | `Bluetooth pairing` |
| Common query rewriting techniques (expansion) (constant 260) | `AWS authentication, IAM credentials, STS AssumeRole, access key, secret key, role ARN` | `Bluetooth pairing, pairing mode, Device not found, forget device, reset earbuds, reconnect` |
| Common query rewriting techniques (decomposition) (constant 264) | `Explain how AWS Inspector authentication, vulnerability ingestion and vulnerability mapping work.` | `Explain how Lumo Buds Pro pairing, firmware updates and noise cancellation work.` |
| Common query rewriting techniques (decomposition) (constant 266) | `How does AWS Inspector authentication work?` | `How does Lumo Buds Pro pairing work?` |
| Common query rewriting techniques (decomposition) (constant 267) | `How are vulnerability findings retrieved?` | `How are firmware updates installed?` |
| Common query rewriting techniques (decomposition) (constant 268) | `How are AWS Inspector findings mapped to ServiceNow VR records?` | `How is noise cancellation set on Lumo Buds Pro?` |
| HyDE: normal search and HyDE search (constants 285, 291) | `How does STS AssumeRole authentication work?` | `How does Bluetooth pairing work?` |
| HyDE search (hypothetical answer) (constant 294) | `"STS AssumeRole allows an AWS user or service to obtain temporary security credentials for an IAM role. The caller must have permission to assume the role, and the target role must trust the caller. The resulting temporary credentials are used to access AWS resources."` | `"Bluetooth pairing lets a phone and an accessory such as earbuds exchange a secure key the first time they connect. The earbuds must be in pairing mode and close to the phone. After pairing, the two devices reconnect automatically."` |
| Parent-child chunks: example (constant 398) | `Suppose you have a 10-page AWS Inspector technical document.` | `Suppose you have a 10-page Lumo Buds Pro user guide.` |
| Parent-child chunks: example (constant 401) | `Parent Chunk 1 – Authentication` | `Parent Chunk 1 – Pairing` |
| Parent-child chunks: example (constant 402) | `Contains the complete authentication section.` | `Contains the complete pairing section.` |
| Parent-child chunks: example (constant 404) | `AWS access key configuration` | `Pairing mode` |
| Parent-child chunks: example (constant 406) | `STS AssumeRole validation` | `Pairing errors` |
| Parent-child chunks: example (constant 408) | `Temporary credentials handling` | `Automatic reconnection` |
| Parent-child chunks: example (constant 409) | `Parent Chunk 2 – Vulnerability Processing` | `Parent Chunk 2 – Battery and charging` |
| Parent-child chunks: example (constant 410) | `Contains the complete vulnerability processing section.` | `Contains the complete battery and charging section.` |
| Parent-child chunks: example (constant 412) | `ListFindings API` | `Charging time` |
| Parent-child chunks: example (constant 414) | `Finding transformation` | `Charging case light` |
| Parent-child chunks: how retrieval works (constant 417) | `How does AWS Inspector validate STS AssumeRole credentials?` | `What does 'Device not found' mean when pairing Lumo Buds Pro?` |
| Parent-child chunks: how retrieval works (constant 430) | ` Pass the larger authentication section to the LLM.` | ` Pass the larger pairing section to the LLM.` |
| Parent-child chunks: how retrieval works (constant 431) | `The LLM now has access to the complete authentication context, rather than just a small isolated paragraph.` | `The LLM now has access to the complete pairing context, rather than just a small isolated paragraph.` |
| Why not just use large chunks? (constant 434) | `For example, a chunk containing authentication, vulnerability processing, and CVSS mapping might have an embedding that represents several different topics.` | `For example, a chunk containing pairing, battery and warranty information might have an embedding that represents several different topics.` |
| Why not just use large chunks? (constant 435) | `A smaller chunk focused on authentication is more likely to retrieve accurately for an authentication-related query.` | `A smaller chunk focused on pairing is more likely to retrieve accurately for a pairing-related query.` |
| Why not just use small chunks? (constant 438) | `"AccessDenied is returned when the role cannot be assumed."` | `"Device not found is shown when the earbuds cannot be detected."` |
| Why not just use small chunks? (constant 440) | `Which role?` | `Which earbuds?` |
| Why not just use small chunks? (constant 441) | `Which API?` | `Detected by which phone?` |
| Why not just use small chunks? (constant 442) | `What permissions are required?` | `Why can't they be detected?` |
| 10. How all these concepts work together (constant 628) | `Suppose you're developing an AI assistant that answers questions from ServiceNow technical documentation.` | `Suppose you're developing an AI assistant that answers questions from Lumo's support documentation.` |
| 10. How all these concepts work together (constant 630) | `AWS Inspector documentation.` | `Lumo Buds documentation.` |
| 10. How all these concepts work together (constant 631) | `Tenable integration documentation.` | `Lumo Speaker documentation.` |
| 10. How all these concepts work together (constant 632) | `Security Hub documentation.` | `Lumo Phone X documentation.` |
| 10. How all these concepts work together (constant 633) | `Vulnerability mapping documentation.` | `Warranty and repair documentation.` |
| 10. How all these concepts work together (constant 636) | `How do I troubleshoot AccessDenied errors during AWS Inspector authentication?` | `How do I fix 'Device not found' when pairing Lumo Buds Pro?` |
| 10. How all these concepts work together (constant 652) | `Restrict the search to AWS Inspector documentation and the user's authorized documents.` | `Restrict the search to Lumo Buds documentation and the user's authorized documents.` |

**Visual** (`assets/js/viz/topics/advanced-rag-concepts.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: workflow | `sub: '“AccessDenied…”'` | `sub: '“Device not found…”'` |
| Visual: workflow | `(“This chunk is from the AWS Inspector integration guide…”)` | `(“This chunk is from the Lumo Buds Pro user guide…”)` |
| Visual: workflow | `'“How do I troubleshoot AccessDenied errors during AWS Inspector authentication?” is rewritten` | `'“How do I fix ‘Device not found’ when pairing Lumo Buds Pro?” is rewritten` |
| Visual: workflow | `Search is restricted to AWS Inspector documentation and to the documents` | `Search is restricted to Lumo Buds documentation and to the documents` |
| Visual: workflow | `exact terms such as AccessDenied and semantically related troubleshooting docs.` | `exact terms such as “Device not found” and semantically related troubleshooting docs.` |
| Visual: workflow | `so the LLM sees the whole authentication section rather than one sentence.` | `so the LLM sees the whole pairing section rather than one sentence.` |
| Visual: BM25 corpus | `title: 'Inspector configuration & auth', text: 'AWS Inspector integration configuration and authentication'` | `title: 'Buds Pro pairing & setup', text: 'Lumo Buds Pro pairing and Bluetooth setup'` |
| Visual: BM25 corpus | `title: 'Security Hub findings', text: 'AWS Security Hub vulnerability findings'` | `title: 'Phone X battery', text: 'Lumo Phone X battery troubleshooting'` |
| Visual: BM25 corpus | `title: 'Configuring Tenable', text: 'Configuring Tenable integration in ServiceNow'` | `title: 'Speaker Bluetooth setup', text: 'Speaker Bluetooth setup guide'` |
| Visual: BM25 corpus | `title: 'AssumeRole fails with AccessDenied', text: 'STS AssumeRole validation fails with AccessDenied when the IAM role does not have sufficient permissions.'` | `title: 'Device not found', text: '“Device not found” appears when the earbuds are still linked to another phone.'` |
| Visual: BM25 corpus | `title: 'Inspector auth procedure', text: 'AWS Inspector authentication configuration and credential validation procedure.'` | `title: 'Buds pairing procedure', text: 'Lumo Buds Bluetooth pairing procedure and connection troubleshooting.'` |
| Visual: BM25 corpus | `title: 'Troubleshoot AccessDenied', text: 'How to troubleshoot AccessDenied errors while assuming an AWS IAM role.'` | `title: 'Clear Device not found', text: 'How to clear a “Device not found” error on Lumo earbuds.'` |
| Visual: BM25 corpus | `title: 'Error code TS-999', text: 'Error code TS-999: the Tenable scan import timed out. Retry the scheduled job.'` | `title: 'Error code E-1042', text: 'Error code E-1042: the speaker couldn’t reach the Wi-Fi network. Restart the router and try again.'` |
| Visual: BM25 corpus | `title: 'vprv1_risk_score field', text: 'The vprv1_risk_score field stores the calculated risk score of a vulnerable item.'` | `title: 'anc_level setting', text: 'The anc_level setting stores the noise-cancellation strength from 0 to 10.'` |
| Visual: BM25 presets and hybrid queries × 2 | `'AWS Inspector integration configuration'` | `'Lumo Buds Bluetooth setup'` |
| Visual: BM25 presets and hybrid queries × 2 | `'What is error code TS-999?'` | `'What is error code E-1042?'` |
| Visual: BM25 presets | `'What does vprv1_risk_score represent?'` | `'What does anc_level represent?'` |
| Visual: BM25 presets and hybrid queries × 2 | `'How can I resolve authentication failures in AWS Inspector?'` | `'How can I fix pairing failures with Lumo Buds?'` |
| Visual: hybrid queries | `label: 'Authentication failures'` | `label: 'Pairing failures'` |
| Visual: hybrid queries | `label: 'Error code TS-999'` | `label: 'Error code E-1042'` |
| Visual: hybrid queries | `label: 'Inspector configuration'` | `label: 'Buds Bluetooth setup'` |
| Visual: query-rewriting knowledge base | `{ id: 'K1', title: 'Inspector · Authentication', text: 'AWS Inspector integration authentication: the integration uses STS AssumeRole to obtain temporary credentials for an IAM role.' }` | `{ id: 'K1', title: 'Buds Pro · Pairing', text: 'Lumo Buds Pro pairing: put the earbuds in pairing mode, then select them in your phone’s Bluetooth settings.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K2', title: 'Inspector · Vulnerability processing', text: 'AWS Inspector vulnerability processing: findings are retrieved using the ListFindings API.' }` | `{ id: 'K2', title: 'Buds Pro · Firmware updates', text: 'Lumo Buds Pro firmware updates: new versions are installed from the Lumo app.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K3', title: 'Inspector · Mapping', text: 'AWS Inspector mapping: container findings are mapped to ServiceNow VR records for running containers.' }` | `{ id: 'K3', title: 'Buds Pro · Noise cancellation', text: 'Lumo Buds Pro noise cancellation: the anc_level setting in the Lumo app controls its strength.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K4', title: 'Tenable · Authentication', text: 'Tenable integration authentication: the scanner authenticates with a Tenable API token.' }` | `{ id: 'K4', title: 'Speaker · Pairing', text: 'Lumo Speaker pairing: the speaker pairs over Wi-Fi.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K5', title: 'Security Hub · Authentication', text: 'Security Hub authentication: requires an IAM user with read-only permissions.' }` | `{ id: 'K5', title: 'Phone X · Connections', text: 'Lumo Phone X connections: Wi-Fi networks, mobile data and Bluetooth devices are listed under Settings.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K6', title: 'Troubleshooting AccessDenied', text: 'AccessDenied means the IAM role trust policy does not allow the caller to assume the role.' }` | `{ id: 'K6', title: 'Troubleshooting Device not found', text: '“Device not found” means the earbuds are still connected to another phone.' }` |
| Visual: query-rewriting knowledge base | `{ id: 'K7', title: 'How AssumeRole works', text: 'AssumeRole returns temporary security credentials. The caller needs permission to assume the role and the role must trust the caller.' }` | `{ id: 'K7', title: 'How Bluetooth pairing works', text: 'Two devices exchange a secure key the first time they connect, then reconnect by themselves when they are close to each other.' }` |
| Visual: query-rewriting knowledge base | `text: 'Release notes 2.0: STS AssumeRole support added to the settings page.'` | `text: 'Release notes 2.0: Bluetooth pairing support added to the settings page.'` |
| Visual: query-rewriting knowledge base | `{ id: 'K9', title: 'Inspector · Overview', text: 'AWS Inspector overview: a one-page summary of authentication, vulnerability ingestion and vulnerability mapping, with links to each detailed section and the release history.' }` | `{ id: 'K9', title: 'Buds Pro · Overview', text: 'Lumo Buds Pro overview: a one-page summary of pairing, firmware updates and noise cancellation, with links to each detailed section and the release history.' }` |
| Visual: HyDE answers | `const HYDE_DOC = 'STS AssumeRole allows an AWS user or service to obtain temporary security credentials for an IAM role. The caller must have permission to assume the role, and the target role must trust the caller. The resulting temporary credentials are used to access AWS resources.';` | `const HYDE_DOC = 'Bluetooth pairing lets a phone and an accessory such as earbuds exchange a secure key the first time they connect. The earbuds must be in pairing mode and close to the phone. After pairing, the two devices reconnect automatically.';` |
| Visual: HyDE answers | `const HYDE_WRONG = 'STS AssumeRole is a Tenable scanner feature: the scanner authenticates with a Tenable API token before each scan.';` | `const HYDE_WRONG = 'Bluetooth pairing is a Lumo Speaker feature: the speaker pairs with the Lumo app over Wi-Fi before each use.';` |
| Visual: HyDE wrong-answer note (rev 4; missed in rev 3) | `'The made-up Tenable answer now pulls in the Tenable chunk. Only real retrieved documents count as evidence — never the hypothetical text.'` | `'The made-up Speaker answer now pulls in the Speaker chunk. Only real retrieved documents count as evidence — never the hypothetical text.'` |
| Visual: query-rewriting techniques | `original: 'What about its authentication?', after: 'How does authentication work in the AWS Inspector integration?'` | `original: 'What about its pairing?', after: 'How does pairing work for Lumo Buds Pro?'` |
| Visual: query-rewriting techniques | `history: ['User: Explain AWS Inspector integration.', 'Assistant: (explains the integration)']` | `history: ['User: Explain Lumo Buds Pro.', 'Assistant: (explains the earbuds)']` |
| Visual: query-rewriting techniques | `note: 'On its own, “its” could mean any integration. Using the conversation, the rewrite names AWS Inspector.'` | `note: 'On its own, “its” could mean any product. Using the conversation, the rewrite names Lumo Buds Pro.'` |
| Visual: query-rewriting techniques | `original: 'AWS authentication', after: 'AWS authentication, IAM credentials, STS AssumeRole, access key, secret key, role ARN'` | `original: 'Bluetooth pairing', after: 'Bluetooth pairing, pairing mode, Device not found, forget device, reset earbuds, reconnect'` |
| Visual: query-rewriting techniques | `so documents that never say “authentication” can match` | `so documents that never say “pairing” can match` |
| Visual: query-rewriting techniques | `original: 'Explain how AWS Inspector authentication, vulnerability ingestion and vulnerability mapping work.',` | `original: 'Explain how Lumo Buds Pro pairing, firmware updates and noise cancellation work.',` |
| Visual: query-rewriting techniques | `subs: ['How does AWS Inspector authentication work?', 'How are vulnerability findings retrieved?', 'How are AWS Inspector findings mapped to ServiceNow VR records?']` | `subs: ['How does Lumo Buds Pro pairing work?', 'How are firmware updates installed?', 'How is noise cancellation set on Lumo Buds Pro?']` |
| Visual: query-rewriting techniques | `original: 'How does STS AssumeRole authentication work?', after: HYDE_DOC` | `original: 'How does Bluetooth pairing work?', after: HYDE_DOC` |
| Visual: query-rewriting techniques | `note: 'The short question matches anything that mentions AssumeRole;` | `note: 'The short question matches anything that mentions pairing;` |
| Visual: chunks | `{ id: 'P1', doc: 'AWS Inspector Integration', title: 'Parent 1 – Authentication' }` | `{ id: 'P1', doc: 'Lumo Buds Pro User Guide', title: 'Parent 1 – Pairing' }` |
| Visual: chunks | `{ id: 'P2', doc: 'AWS Inspector Integration', title: 'Parent 2 – Vulnerability Processing' }` | `{ id: 'P2', doc: 'Lumo Buds Pro User Guide', title: 'Parent 2 – Battery and charging' }` |
| Visual: chunks | `{ id: 'P3', doc: 'AWS Security Hub Integration', title: 'Parent 3 – Vulnerability Processing' }` | `{ id: 'P3', doc: 'Lumo Speaker User Guide', title: 'Parent 3 – Battery and charging' }` |
| Visual: chunks | `text: 'Access key configuration: enter the access key and secret key of the integration user.',` | `text: 'Pairing mode: hold both earbud buttons for 3 seconds until the light blinks white.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation, Authentication section. It describes the integration user’s keys.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes how to start pairing mode.'` |
| Visual: chunks | `text: 'STS AssumeRole validation: AccessDenied is returned when the role cannot be assumed.',` | `text: 'Pairing errors: “Device not found” is shown when the earbuds cannot be detected.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation, Authentication section. It describes AssumeRole validation errors.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes pairing errors.'` |
| Visual: chunks | `text: 'The role ARN is set on the integration record. The user needs sts:AssumeRole permission, and the role’s trust policy must allow that user.',` | `text: 'If the earbuds are still connected to another phone, forget them in that phone’s Bluetooth settings first.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation, Authentication section. It lists role and permission requirements.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It explains why pairing fails and how to fix it.'` |
| Visual: chunks | `text: 'Temporary credentials handling: credentials expire after one hour and are refreshed before each sync.',` | `text: 'Automatic reconnection: after the first pairing, the earbuds reconnect to the last device by themselves.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation, Authentication section. It describes temporary credentials.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide, Pairing section. It describes automatic reconnection.'` |
| Visual: chunks | `text: 'Findings are retrieved using the ListFindings API.',` | `text: 'A full charge takes about 90 minutes.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation for ServiceNow Vulnerability Response. It describes how vulnerability findings are retrieved from AWS Inspector.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide, in the Battery and charging section. It describes how long the earbuds take to charge.'` |
| Visual: chunks | `text: 'Each finding is transformed into a vulnerable item.',` | `text: 'The case light blinks red when the battery is below 10%.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Inspector integration documentation. It describes how Inspector findings are transformed.'` | `ctx: 'This chunk is from the Lumo Buds Pro user guide. It describes the charging case light.'` |
| Visual: chunks | `text: 'Findings are retrieved using the GetFindings API.',` | `text: 'A full charge takes about 3 hours.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Security Hub integration documentation. It describes how findings are retrieved from Security Hub.'` | `ctx: 'This chunk is from the Lumo Speaker user guide. It describes how long the speaker takes to charge.'` |
| Visual: chunks | `text: 'Findings are grouped by product before import.',` | `text: 'The speaker plays music while plugged in.',` |
| Visual: chunks | `ctx: 'This chunk is from the AWS Security Hub integration documentation. It describes how Security Hub findings are grouped.'` | `ctx: 'This chunk is from the Lumo Speaker user guide. It describes using the speaker while plugged in.'` |
| Visual: chunk questions | `{ value: 'find', label: 'Inspector findings', text: 'How are AWS Inspector findings retrieved?', want: '2.1',` | `{ value: 'find', label: 'Buds Pro charging time', text: 'How long do Lumo Buds Pro take to charge?', want: '2.1',` |
| Visual: chunk questions | `{ label: 'Retrieves the AWS Inspector chunk, not Security Hub’s', test: (top, ctx) => top === '2.1' && !ctx.tie, fail: 'Both chunks read “Findings are retrieved using the … API” — nothing says which integration.' }` | `{ label: 'Retrieves the Buds Pro chunk, not the Speaker’s', test: (top, ctx) => top === '2.1' && !ctx.tie, fail: 'Both chunks read “A full charge takes about …” — nothing says which product.' }` |
| Visual: chunk questions | `{ label: 'Names the API: ListFindings', test: (top, ctx) => ctx.text.includes('ListFindings') && !ctx.tie, fail: 'ListFindings and GetFindings both arrive; the LLM has to guess which is Inspector’s.' }` | `{ label: 'States the time: 90 minutes', test: (top, ctx) => ctx.text.includes('90 minutes') && !ctx.tie, fail: '90 minutes and 3 hours both arrive; the LLM has to guess which is the earbuds’.' }` |
| Visual: chunk questions | `{ value: 'validate', label: 'Validate AssumeRole', text: 'How does AWS Inspector validate STS AssumeRole credentials?', want: '1.2',` | `{ value: 'validate', label: 'Device not found', text: 'What does ‘Device not found’ mean when pairing Lumo Buds Pro?', want: '1.2',` |
| Visual: chunk questions | `{ label: 'Explains the AccessDenied error', test: (top, ctx) => ctx.text.includes('AccessDenied') }` | `{ label: 'Explains the “Device not found” error', test: (top, ctx) => ctx.text.includes('Device not found') }` |
| Visual: chunk questions | `{ label: 'Which role: the role ARN on the integration record', test: (top, ctx) => ctx.text.includes('role ARN'),` | `{ label: 'Why: still connected to another phone', test: (top, ctx) => ctx.text.includes('another phone'),` |
| Visual: chunk questions | `{ label: 'Which permission: sts:AssumeRole + trust policy', test: (top, ctx) => ctx.text.includes('trust policy'),` | `{ label: 'Fix: forget the earbuds on that phone', test: (top, ctx) => ctx.text.includes('forget'),` |

## A3. #7 and #9: the configuration item ("CI")

### `agent-fundamentals`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 1. Understanding the big picture (constant 13) | `Imagine building an AI assistant that can investigate a ServiceNow vulnerability incident.` | `Imagine building an AI assistant that can help a traveler whose flight was cancelled.` |
| 1. Understanding the big picture (constant 15) | `Investigate vulnerability INC10045, identify its affected CI, check whether a fix is available, and prepare a remediation recommendation.` | `Look into booking BK-10045, find the cancelled flight, check whether a later flight has free seats, and prepare a rebooking recommendation.` |
| 1. Understanding the big picture (constant 16) | `A normal LLM might explain how to investigate the incident.` | `A normal LLM might explain how to rebook a cancelled flight.` |
| 1. Understanding the big picture (constant 18) | `Retrieve the incident details.` | `Retrieve the booking details.` |
| 1. Understanding the big picture (constant 19) | `Identify the affected configuration item.` | `Identify the cancelled flight.` |
| 1. Understanding the big picture (constant 20) | `Query vulnerability records.` | `Check the flight status.` |
| 1. Understanding the big picture (constant 21) | `Search for remediation information.` | `Search for later flights.` |
| Planning vs execution (constant 275) | `Search vulnerability database` | `Look up the booking` |
| Planning vs execution (constant 276) | `Call vulnerability API` | `Call bookings API` |
| Planning vs execution (constant 277) | `Identify affected CI` | `Check the flight` |
| Planning vs execution (constant 278) | `Query ServiceNow` | `Call flight-status API` |
| Planning vs execution (constant 279) | `Check patch availability` | `Find a free seat` |
| Planning vs execution (constant 280) | `Search vendor advisory` | `Call flight-search API` |

**Code block: Planning implementation** (block `dac4a18f`)

Original:

```text
plan = {
    "goal": "Investigate vulnerability",
    "steps": [
        {
            "id": 1,
            "task": "Fetch vulnerability details",
            "status": "pending"
        },
        {
            "id": 2,
            "task": "Identify affected CI",
            "status": "pending"
        },
        {
            "id": 3,
            "task": "Check remediation",
            "status": "pending"
        }
    ]
}
```

Replacement:

```text
plan = {
    "goal": "Rebook cancelled passenger",
    "steps": [
        {
            "id": 1,
            "task": "Fetch booking details",
            "status": "pending"
        },
        {
            "id": 2,
            "task": "Check flight status",
            "status": "pending"
        },
        {
            "id": 3,
            "task": "Find alternative flight",
            "status": "pending"
        }
    ]
}
```

**Visual** (`assets/js/viz/topics/agent-fundamentals.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: planning step | `fetch vulnerability details, identify the affected CI, check remediation` | `fetch booking details, check the flight status, find an alternative flight` |

### `mcp-and-agent-communication`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 2.2 What is an MCP server? (constant 188) | `For example, you could create a custom MCP server for your ServiceNow environment.` | `For example, you could create a custom MCP server for your library system.` |
| 2.2 What is an MCP server? (constant 192) | `get_vulnerability` | `get_book` |
| 2.2 What is an MCP server? (constant 193) | `Retrieve a vulnerability` | `Retrieve a book` |
| 2.2 What is an MCP server? (constant 194) | `search_vulnerabilities` | `search_books` |
| 2.2 What is an MCP server? (constant 195) | `Search vulnerabilities` | `Search books` |
| 2.2 What is an MCP server? (constant 196) | `get_ci_details` | `get_member_details` |
| 2.2 What is an MCP server? (constant 197) | `Retrieve configuration item details` | `Retrieve member details` |
| 2.2 What is an MCP server? (constant 198) | `update_vit_status` | `update_loan_status` |
| 2.2 What is an MCP server? (constant 199) | `Update vulnerability item status` | `Update loan status` |
| 2.2 What is an MCP server? (constant 200) | `get_integration_status` | `get_system_status` |
| 2.2 What is an MCP server? (constant 201) | `Check integration health` | `Check system health` |
| 2.2 What is an MCP server? (constant 202) | `Instead of asking an LLM to understand your entire ServiceNow backend, you provide clearly defined capabilities.` | `Instead of asking an LLM to understand your entire library system, you provide clearly defined capabilities.` |

## A4. #8: the human-approval reviewer

### `advanced-agent-architectures`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| Human-in-the-loop: workflow (constant 227) | `AI Agent identifies a vulnerability.` | `The AI agent receives a refund claim.` |
| Human-in-the-loop: workflow (constant 228) | `Risk Assessment Agent determines severity.` | `Risk Assessment Agent checks eligibility and fraud risk.` |
| Human-in-the-loop: workflow (constant 229) | `Remediation Agent generates a remediation plan.` | `Resolution Agent recommends a €780 refund.` |
| Human-in-the-loop: workflow (constant 231) | `A security administrator reviews the recommendation.` | `A support manager reviews the recommendation.` |
| Human-in-the-loop: workflow (constant 232) | `The administrator approves or rejects it.` | `The manager approves or rejects it.` |
| Common stop conditions (constant 297) | `Vulnerability report completed.` | `Claim decision completed.` |
| Common stop conditions (constant 309) | `CVE API unavailable.` | `Orders API unavailable.` |
| Common stop conditions (constant 312) | `Admin rejects remediation.` | `Manager rejects the refund.` |
| 7.3 LangChain vs LangGraph (constant 576) | `Searches for vulnerability information.` | `Searches for order and delivery details.` |
| 7.3 LangChain vs LangGraph (constant 579) | `Pauses for administrator approval.` | `Pauses for manager approval.` |
| 8. “Where do our concepts fit?” table (human-in-the-loop) (constant 626) | `Administrator approves production remediation.` | `A manager approves the high-value refund.` |

**Visual** (`assets/js/viz/topics/advanced-agent-architectures.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: architecture | `sub: 'admin decides'` | `sub: 'manager decides'` |
| Visual: architecture | `until an administrator approves or rejects the production change.` | `until a manager approves or rejects the refund.` |
| Visual: approval panel | `>Security administrator<` | `>Support manager<` |
| Visual: stop conditions | `ex: 'Admin rejects remediation'` | `ex: 'Manager rejects the refund'` |
| Visual: stop conditions | `label: 'Admin rejects', event: { at: 6, id: 'human', text: 'Remediation proposed — the administrator rejects it.' }` | `label: 'Manager rejects', event: { at: 6, id: 'human', text: 'Refund proposed — the manager rejects it.' }` |

## A5. #9: the computer-use screen steps

### `mcp-and-agent-communication`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 5.2 Traditional tool calling vs computer use (constant 509) | `Consider two ways of creating a Jira ticket.` | `Consider two ways of creating a GitHub issue.` |
| 5.2 Traditional tool calling vs computer use (constant 514) | `The AI calls the function, which creates the ticket.` | `The AI calls the function, which creates the issue.` |
| 5.2 Traditional tool calling vs computer use (constant 518) | `Opens the Jira website.` | `Opens the GitHub website.` |
| 5.2 Traditional tool calling vs computer use (constant 520) | `Clicks Create Issue.` | `Clicks New issue.` |
| 5.2 Traditional tool calling vs computer use (constant 521) | `Selects the project.` | `Selects the repository.` |
| 5.2 Traditional tool calling vs computer use (constant 524) | `Selects priority.` | `Selects a label.` |
| 5.2 Traditional tool calling vs computer use (constant 526) | `Checks whether the ticket was successfully created.` | `Checks whether the issue was successfully created.` |
| 5.5 Example using computer use (constant 575) | `"Log in to our ServiceNow development instance and find all open critical vulnerabilities."` | `"Log in to the library's admin website and find all books overdue by more than 30 days."` |
| 5.5 Example using computer use (constant 579) | `Notice that this workflow doesn't require a dedicated ServiceNow API integration. The agent interacts with the application interface.` | `Notice that this workflow doesn't require a dedicated library API integration. The agent interacts with the application interface.` |
| 5.5 Example using computer use (constant 580) | `However, if a stable and authorized ServiceNow API exists, API integration is generally preferable for structured data retrieval.` | `However, if a stable and authorized library API exists, API integration is generally preferable for structured data retrieval.` |

**Code block: 5.2 Traditional tool calling vs computer use** (block `72fe51d6`)

Original:

```text
def create_jira_ticket(
    title: str,
    description: str,
    priority: str
):
    # Call Jira REST API
    pass
```

Replacement:

```text
def create_github_issue(
    title: str,
    description: str,
    label: str
):
    # Call GitHub REST API
    pass
```

**Code block: 5.5 Example using computer use** (block `8b8879f1`)

Original:

```text
Step 1: Take screenshot
        |
        v
Step 2: Locate login screen
        |
        v
Step 3: Enter credentials
        |
        v
Step 4: Navigate to Vulnerability module
        |
        v
Step 5: Apply Critical + Open filters
        |
        v
Step 6: Read matching records
        |
        v
Step 7: Verify displayed results
        |
        v
Step 8: Return summary
```

Replacement:

```text
Step 1: Take screenshot
        |
        v
Step 2: Locate login screen
        |
        v
Step 3: Enter credentials
        |
        v
Step 4: Navigate to the Loans page
        |
        v
Step 5: Apply 30+ days + On loan filters
        |
        v
Step 6: Read matching records
        |
        v
Step 7: Verify displayed results
        |
        v
Step 8: Return summary
```

**Visual** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: computer-use demo | `title: 'Open the Vulnerability module'` | `title: 'Open the Loans page'` |
| Visual: computer-use demo | `title: 'Apply Critical + Open filters'` | `title: 'Apply 30+ days + On loan filters'` |
| Visual: computer-use demo | `body: '3 open critical vulnerabilities: VIT0010041, VIT0010044, VIT0010046.'` | `body: '3 loans overdue by more than 30 days: LN-0041, LN-0044, LN-0046.'` |
| Visual: computer-use demo | `const rows = filtered ? VULNS.filter((v) => v.sev === 'Critical' && v.state === 'Open') : VULNS;` | `const rows = filtered ? LOANS.filter((v) => v.overdue === '30+ days' && v.state === 'On loan') : LOANS;` |
| Visual: computer-use demo | `>ServiceNow · dev instance<` | `>Riverside Library · admin site<` |
| Visual: computer-use demo | `'svc-vuln-agent'` | `'svc-loans-agent'` |
| Visual: computer-use demo | `<span class="v-muted">Self-Service</span><strong>Vulnerability Response</strong><span class="v-muted">Incidents</span>` | `<span class="v-muted">Catalogue</span><strong>Loans</strong><span class="v-muted">Members</span>` |
| Visual: computer-use demo | `>Vulnerable items<` | `>Loans<` |
| Visual: computer-use demo | `${['Critical', 'Open'].map((f) =>` | `${['30+ days', 'On loan'].map((f) =>` |
| Visual: computer-use demo | `<span>${v.id}</span><span style=${{ color: v.sev === 'Critical' ? 'var(--bad)' : 'var(--text-2)' }}>${v.sev}</span>` | `<span>${v.id}</span><span style=${{ color: v.overdue === '30+ days' ? 'var(--bad)' : 'var(--text-2)' }}>${v.overdue}</span>` |
| Visual: computer-use demo | `servicenow-dev.example.com/${s.screen === 'login' ? 'login' : s.screen === 'home' ? 'home' : 'vulnerable_items'}` | `library-admin.example.com/${s.screen === 'login' ? 'login' : s.screen === 'home' ? 'home' : 'loans'}` |
| Visual: computer-use demo | `“Log in to our ServiceNow development instance and find all open critical vulnerabilities.”` | `“Log in to the library’s admin website and find all books overdue by more than 30 days.”` |
| Visual: computer-use demo | `The same data via an authorized ServiceNow API would be one structured tool call` | `The same data via an authorized library API would be one structured tool call` |

**Visual: computer-use demo** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

Original:

```js
const VULNS = [
  { id: 'VIT0010041', sev: 'Critical', state: 'Open' },
  { id: 'VIT0010042', sev: 'High', state: 'Open' },
  { id: 'VIT0010043', sev: 'Critical', state: 'Closed' },
  { id: 'VIT0010044', sev: 'Critical', state: 'Open' },
  { id: 'VIT0010045', sev: 'Medium', state: 'Open' },
  { id: 'VIT0010046', sev: 'Critical', state: 'Open' },
];
```

Replacement:

```js
const LOANS = [
  { id: 'LN-0041', overdue: '30+ days', state: 'On loan' },
  { id: 'LN-0042', overdue: '1–30 days', state: 'On loan' },
  { id: 'LN-0043', overdue: '30+ days', state: 'Returned' },
  { id: 'LN-0044', overdue: '30+ days', state: 'On loan' },
  { id: 'LN-0045', overdue: 'Not overdue', state: 'On loan' },
  { id: 'LN-0046', overdue: '30+ days', state: 'On loan' },
];
```

## A6. Visual titles and summaries

### `prompting-and-model-capabilities`

**Visual** (`assets/js/viz/topics/prompting-and-model-capabilities.js`)

| Where | Original | Replacement |
|---|---|---|
| #2 scene “Follow one request through an AI assistant” | `Step through the guide’s vulnerability assistant to see where each technique sits` | `Step through the guide’s customer-support assistant to see where each technique sits` |

### `embeddings-vector-databases-semantic-search`

**Visual** (`assets/js/viz/topics/embeddings-vector-databases-semantic-search.js`)

| Where | Original | Replacement |
|---|---|---|
| #3 scene “Split a document into chunks” | `chunking on an AWS integration document and watch` | `chunking on the SkyCast developer guide and watch` |

### `rag-optimization`

**Visual** (`assets/js/viz/topics/rag-optimization.js`)

| Where | Original | Replacement |
|---|---|---|
| #5 scene “Agentic RAG: plan, retrieve, check, repeat” | `Run the guide’s AWS Inspector vs Tenable comparison` | `Run the guide’s TelcoOne vs Wavelink roaming comparison` |

### `agent-fundamentals`

**Visual** (`assets/js/viz/topics/agent-fundamentals.js`)

| Where | Original | Replacement |
|---|---|---|
| #7 scene “Follow one agent run end to end” | `Step through the guide’s vulnerability-investigation agent` | `Step through the guide’s flight-rebooking agent` |

### `advanced-agent-architectures`

**Visual** (`assets/js/viz/topics/advanced-agent-architectures.js`)

| Where | Original | Replacement |
|---|---|---|
| #8 scene “Walk a production multi-agent workflow” | `Step through the guide’s vulnerability-remediation system` | `Step through the guide’s refund-claim system` |
| #8 scene “Handoffs vs orchestrator-worker” | `then fan 100 findings out to parallel workers` | `then fan 100 claims out to parallel workers` |

### `mcp-and-agent-communication`

**Visual** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

| Where | Original | Replacement |
|---|---|---|
| #9 scene “One request through MCP, A2A and authorization” | `Follow the guide’s enterprise vulnerability-management example from user request to verified ServiceNow update.` | `Follow the guide’s library-operations example from user request to verified member-record update.` |
| #9 scene “Computer use: the perception-action loop” | `Watch an agent log in and filter vulnerabilities through screenshots` | `Watch an agent log in and filter overdue loans through screenshots` |

### `reliability-and-observability`

**Visual** (`assets/js/viz/topics/reliability-and-observability.js`)

| Where | Original | Replacement |
|---|---|---|
| #12 scene title | `title: 'Retry a “create incident” tool safely'` | `title: 'Retry a “place order” tool safely'` |

## B1. #4 Advanced RAG: intro, contextual retrieval, metadata filters and document parsing

### `advanced-rag-concepts`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| Intro (constant 10) | `How do I configure AWS Inspector integration in ServiceNow?` | `How do I pair Lumo Buds Pro with a Windows laptop?` |
| Intro (constant 11) | `Your knowledge base might contain hundreds of documents about AWS Inspector, AWS Security Hub, credentials, API configurations, vulnerability mappings, and troubleshooting.` | `Your knowledge base might contain hundreds of documents about Lumo phones, earbuds, speakers, accounts, warranty, and troubleshooting.` |
| 1. Where each concept fits (pipeline) (constant 17) | `"How do I configure AWS Inspector integration?"` | `"How do I pair Lumo Buds Pro with a laptop?"` |
| What is contextual retrieval? (constant 331) | ` AWS Inspector Integration` | ` Lumo Buds Pro User Guide` |
| What is contextual retrieval? (constant 332) | `Section 1: Authentication` | `Section 1: Pairing` |
| What is contextual retrieval? (constant 333) | `"Use STS AssumeRole to obtain temporary credentials."` | `"Hold both buttons for 3 seconds to enter pairing mode."` |
| What is contextual retrieval? (constant 334) | `Section 2: Vulnerability Processing` | `Section 2: Battery and charging` |
| What is contextual retrieval? / How contextual retrieval solves this (constants 335, 340, 350) | `"Findings are retrieved using the ListFindings API."` | `"A full charge takes about 90 minutes."` |
| What is contextual retrieval? (constant 336) | `Section 3: Mapping` | `Section 3: Noise cancellation` |
| What is contextual retrieval? (constant 337) | `"Container findings are mapped to running container vulnerabilities."` | `"The anc_level setting controls noise-cancellation strength from 0 to 10."` |
| What is contextual retrieval? (what is missing) (constant 342) | `Which integration?` | `Which product?` |
| What is contextual retrieval? (what is missing) (constant 343) | `Which AWS service?` | `Which model?` |
| What is contextual retrieval? (what is missing) (constant 344) | `What kind of findings?` | `The earbuds or the case?` |
| What is contextual retrieval? (what is missing) (constant 345) | `What is the purpose of this API?` | `Charged how?` |
| How contextual retrieval solves this (constant 352) | `"This chunk is from the AWS Inspector integration documentation for ServiceNow Vulnerability Response. It describes how vulnerability findings are retrieved from AWS Inspector."` | `"This chunk is from the Lumo Buds Pro user guide, in the Battery and charging section. It describes how long the earbuds take to charge."` |
| How contextual retrieval solves this (constant 354) | `"This chunk is from the AWS Inspector integration documentation for ServiceNow Vulnerability Response. It describes how vulnerability findings are retrieved from AWS Inspector. Findings are retrieved using the ListFindings API."` | `"This chunk is from the Lumo Buds Pro user guide, in the Battery and charging section. It describes how long the earbuds take to charge. A full charge takes about 90 minutes."` |
| How does it work? (contextual retrieval flow) (constant 358) | `AWS Inspector Integration Guide` | `Lumo Buds Pro User Guide` |
| What are metadata filters? (constant 480) | `Show me AWS Inspector vulnerability documentation.` | `Show me Lumo Buds Pro troubleshooting documentation.` |
| How does it work? (metadata flow) (constant 487) | `AWS Inspector vulnerability documentation` | `Lumo Buds Pro troubleshooting documentation` |
| How does it work? (metadata flow) (constant 489) | `integration = AWS Inspector` | `product = Lumo Buds Pro` |
| How does it work? (metadata flow) (constant 490) | `category = vulnerability` | `category = troubleshooting` |
| Common metadata fields (constant 498) | `aws_inspector.pdf` | `lumo_buds_pro_guide.pdf` |
| Common metadata fields (constant 499) | `Integration` | `Product` |
| Common metadata fields (constant 500) | `AWS Inspector` | `Lumo Buds Pro` |
| Common metadata fields (constant 506) | `security` | `support` |
| Example: parsing a technical PDF (constant 554) | `Imagine uploading an AWS Inspector technical specification containing:` | `Imagine uploading a Lumo Buds Pro technical specification containing:` |
| Example: parsing a technical PDF (PDF) (constant 556) | `AWS Inspector Integration` | `Lumo Buds Pro Specifications` |
| Example: parsing a technical PDF (PDF) (constant 557) | `Authentication` | `Connectivity` |
| Example: parsing a technical PDF (PDF) (constant 558) | `The integration uses AWS STS AssumeRole to obtain temporary credentials.` | `The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.` |
| Example: parsing a technical PDF (PDF) (constant 559) | `Configuration` | `Controls` |
| Example: parsing a technical PDF (table header) (constant 560) | `Parameter` | `Action` |
| Example: parsing a technical PDF (table header) (constant 561) | `Description` | `How to do it` |
| Example: parsing a technical PDF (table) (constant 562) | `Region` | `Pairing mode` |
| Example: parsing a technical PDF (table) (constant 563) | `AWS region` | `Hold both buttons for 3 seconds` |
| Example: parsing a technical PDF (table) (constant 564) | `Role ARN` | `Reset` |
| Example: parsing a technical PDF (table) (constant 565) | `IAM role` | `Hold the case button for 10 seconds` |
| Example: parsing a technical PDF (table) (constant 566) | `Access Key` | `Power off` |
| Example: parsing a technical PDF (table) (constant 567) | `AWS access key` | `Hold both buttons for 8 seconds` |
| Example: parsing a technical PDF (diagram) (constant 569) | `AWS Credentials` | `Open the case` |
| Example: parsing a technical PDF (diagram) (constant 570) | `STS Validation` | `Bluetooth pairing` |
| Example: parsing a technical PDF (diagram) (constant 571) | `ListFindings API` | `Lumo app setup` |
| Example: parsing a technical PDF (after parsing) (constant 575) | `AWS Inspector Integration. Authentication: The integration uses AWS STS AssumeRole to obtain temporary credentials.` | `Lumo Buds Pro Specifications. Connectivity: The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.` |
| Example: parsing a technical PDF (after parsing) (constant 577) | `Region → AWS region; Role ARN → IAM role; Access Key → AWS access key.` | `Pairing mode → Hold both buttons for 3 seconds; Reset → Hold the case button for 10 seconds; Power off → Hold both buttons for 8 seconds.` |
| Example: parsing a technical PDF (after parsing) (constant 579) | `AWS Credentials → STS Validation → ListFindings API.` | `Open the case → Bluetooth pairing → Lumo app setup.` |
| 4. LLM-based parsing (constant 611) | `For example, an LLM might interpret a diagram describing an AWS authentication workflow and convert it into a textual explanation.` | `For example, an LLM might interpret a diagram describing the earbuds’ pairing workflow and convert it into a textual explanation.` |
| Why is document parsing important? (table) (constant 614) | `Plugin ID` | `Model` |
| Why is document parsing important? (table) (constant 615) | `Severity` | `Battery life` |
| Why is document parsing important? (table) (constant 616) | `10001` | `LB-1` |
| Why is document parsing important? (table) (constant 617) | `Critical` | `6 hours` |
| Why is document parsing important? (table) (constant 618) | `10002` | `LB-PRO-2` |
| Why is document parsing important? (table) (constant 619) | `High` | `8 hours` |
| Why is document parsing important? (constant 621) | `Plugin ID Severity 10001 Critical 10002 High` | `Model Battery life LB-1 6 hours LB-PRO-2 8 hours` |

**Code block: Is this the same as adding metadata?** (block `ff55fdd7`)

Original:

```text
metadata = {
    "source": "aws_inspector.pdf",
    "section": "vulnerability_processing"
}
```

Replacement:

```text
metadata = {
    "source": "lumo_buds_pro_guide.pdf",
    "section": "battery_and_charging"
}
```

**Code block: What are metadata filters? (document metadata)** (block `96cbb7c2`)

Original:

```text
{
    "source": "aws_inspector.pdf",
    "integration": "AWS Inspector",
    "category": "vulnerability",
    "version": "2.0",
    "department": "security"
}
```

Replacement:

```text
{
    "source": "lumo_buds_pro_guide.pdf",
    "product": "Lumo Buds Pro",
    "category": "troubleshooting",
    "version": "2.0",
    "department": "support"
}
```

**Code block: What are metadata filters? (filter)** (block `771d30f2`)

Original:

```text
{
    "integration": "AWS Inspector",
    "category": "vulnerability"
}
```

Replacement:

```text
{
    "product": "Lumo Buds Pro",
    "category": "troubleshooting"
}
```

**Visual** (`assets/js/viz/topics/advanced-rag-concepts.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: chunk demo callout | `Contextual retrieval keeps an isolated chunk’s meaning (which integration?) at the cost of ingestion-time LLM calls. Parent-child keeps the surrounding content (which role, which permission?) at the cost of a larger payload.` | `Contextual retrieval keeps an isolated chunk’s meaning (which product?) at the cost of ingestion-time LLM calls. Parent-child keeps the surrounding content (why it happens, how to fix it) at the cost of a larger payload.` |
| Visual: metadata-filter check | `if (integ && r.integration !== 'AWS Inspector') return 'integration';` | `if (integ && r.product !== 'Lumo Buds Pro') return 'product';` |
| Visual: metadata-filter formula | `...(integ ? ["integration = 'AWS Inspector'"] : [])` | `...(integ ? ["product = 'Lumo Buds Pro'"] : [])` |
| Visual: metadata-filter toggle | `<${Toggle} label="integration = AWS Inspector"` | `<${Toggle} label="product = Lumo Buds Pro"` |
| Visual: metadata-filter panel title | `'“Show me AWS Inspector vulnerability documentation.” · chunks by similarity (illustrative)'` | `'“Show me Lumo Buds Pro troubleshooting documentation.” · chunks by similarity (illustrative)'` |
| Visual: metadata-filter table header | `['sim', 'chunk', 'tenant_id', 'integration', 'version', 'access', 'outcome']` | `['sim', 'chunk', 'tenant_id', 'product', 'version', 'access', 'outcome']` |
| Visual: metadata-filter table cell | `<td style=${{ padding: '5px 6px' }}>${r.integration}</td>` | `<td style=${{ padding: '5px 6px' }}>${r.product}</td>` |
| Visual: parsing demo, flat text | `const FLAT = 'AWS Inspector Integration Authentication The integration uses AWS STS AssumeRole to obtain temporary credentials. Configuration Parameter Description Region AWS region Role ARN IAM role Access Key AWS access key Workflow AWS Credentials STS Validation ListFindings API Plugin ID Severity 10001 Critical 10002 High';` | `const FLAT = 'Lumo Buds Pro Specifications Connectivity The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically. Controls Action How to do it Pairing mode Hold both buttons for 3 seconds Reset Hold the case button for 10 seconds Power off Hold both buttons for 8 seconds Workflow Open the case Bluetooth pairing Lumo app setup Model Battery life LB-1 6 hours LB-PRO-2 8 hours';` |
| Visual: parsing demo, OCR misreads (“m” read as “rn”, “1” read as “l”) | `FLAT.replace('Inspector', 'lnspector').replace('10001', '1000l')` | `FLAT.replace('Lumo', 'Lurno').replace('LB-1', 'LB-l')` |
| Visual: parsing demo, vision-LLM diagram text | `LAYOUT.replace('[figure: 3 boxes with arrows]', 'AWS Credentials → STS Validation → ListFindings API')` | `LAYOUT.replace('[figure: 3 boxes with arrows]', 'Open the case → Bluetooth pairing → Lumo app setup')` |
| Visual: parsing demo, PDF title | `>AWS Inspector Integration</div>` | `>Lumo Buds Pro Specifications</div>` |
| Visual: parsing demo, PDF heading | `<div style=${{ fontWeight: 700 }}>Authentication</div>` | `<div style=${{ fontWeight: 700 }}>Connectivity</div>` |
| Visual: parsing demo, PDF sentence | `>The integration uses AWS STS AssumeRole to obtain temporary credentials.</div>` | `>The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.</div>` |
| Visual: parsing demo, PDF table header | `${['Parameter', 'Description'].map(` | `${['Action', 'How to do it'].map(` |
| Visual: parsing demo, PDF table rows | `${[['Region', 'AWS region'], ['Role ARN', 'IAM role'], ['Access Key', 'AWS access key']].map(` | `${[['Pairing mode', 'Hold both buttons for 3 seconds'], ['Reset', 'Hold the case button for 10 seconds'], ['Power off', 'Hold both buttons for 8 seconds']].map(` |
| Visual: parsing demo, PDF second table header | `${['Plugin ID', 'Severity'].map(` | `${['Model', 'Battery life'].map(` |
| Visual: parsing demo, PDF second table rows | `${[['10001', 'Critical'], ['10002', 'High']].map(` | `${[['LB-1', '6 hours'], ['LB-PRO-2', '8 hours']].map(` |
| Visual: parsing demo, PDF diagram | `<span style=${box}>AWS Credentials</span><span aria-hidden="true">→</span><span style=${box}>STS Validation</span><span aria-hidden="true">→</span><span style=${box}>ListFindings API</span>` | `<span style=${box}>Open the case</span><span aria-hidden="true">→</span><span style=${box}>Bluetooth pairing</span><span aria-hidden="true">→</span><span style=${box}>Lumo app setup</span>` |
| Visual: parsing demo, caption | `If the table row “10002 \| High” is flattened into “Plugin ID Severity 10001 Critical 10002 High”, no embedding model can restore which severity belongs to which plugin.` | `If the table row “LB-PRO-2 \| 8 hours” is flattened into “Model Battery life LB-1 6 hours LB-PRO-2 8 hours”, no embedding model can restore which battery life belongs to which model.` |

**Visual: metadata-filter documents (same tenants, versions, access levels and scores)** (`assets/js/viz/topics/advanced-rag-concepts.js`)

Original:

```js
const MF_ROWS = [
  { id: 'c1', title: 'Inspector findings guide', tenant: 'company_A', integration: 'AWS Inspector', version: '2.0', access: 'public', score: 0.91 },
  { id: 'c2', title: 'Company B · Inspector export', tenant: 'company_B', integration: 'AWS Inspector', version: '2.0', access: 'public', score: 0.89 },
  { id: 'c3', title: 'Inspector findings guide (v1)', tenant: 'company_A', integration: 'AWS Inspector', version: '1.0', access: 'public', score: 0.88 },
  { id: 'c4', title: 'Inspector admin key rotation', tenant: 'company_A', integration: 'AWS Inspector', version: '2.0', access: 'admin', score: 0.86 },
  { id: 'c5', title: 'Security Hub findings', tenant: 'company_A', integration: 'Security Hub', version: '2.0', access: 'public', score: 0.84 },
  { id: 'c6', title: 'Tenable vulnerability import', tenant: 'company_A', integration: 'Tenable', version: '2.0', access: 'public', score: 0.8 },
  { id: 'c7', title: 'Inspector severity mapping', tenant: 'company_A', integration: 'AWS Inspector', version: '2.0', access: 'public', score: 0.78 },
  { id: 'c8', title: 'Company B · Inspector API keys', tenant: 'company_B', integration: 'AWS Inspector', version: '2.0', access: 'admin', score: 0.75 },
  { id: 'c9', title: 'Inspector container findings', tenant: 'company_A', integration: 'AWS Inspector', version: '2.0', access: 'public', score: 0.72 },
];
```

Replacement:

```js
const MF_ROWS = [
  { id: 'c1', title: 'Buds Pro troubleshooting guide', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.91 },
  { id: 'c2', title: 'Company B · Buds Pro repair notes', tenant: 'company_B', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.89 },
  { id: 'c3', title: 'Buds Pro troubleshooting guide (v1)', tenant: 'company_A', product: 'Lumo Buds Pro', version: '1.0', access: 'public', score: 0.88 },
  { id: 'c4', title: 'Buds Pro repair-centre admin guide', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'admin', score: 0.86 },
  { id: 'c5', title: 'Phone X troubleshooting', tenant: 'company_A', product: 'Lumo Phone X', version: '2.0', access: 'public', score: 0.84 },
  { id: 'c6', title: 'Speaker troubleshooting', tenant: 'company_A', product: 'Lumo Speaker', version: '2.0', access: 'public', score: 0.8 },
  { id: 'c7', title: 'Buds Pro error codes', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.78 },
  { id: 'c8', title: 'Company B · Buds Pro price list', tenant: 'company_B', product: 'Lumo Buds Pro', version: '2.0', access: 'admin', score: 0.75 },
  { id: 'c9', title: 'Buds Pro firmware troubleshooting', tenant: 'company_A', product: 'Lumo Buds Pro', version: '2.0', access: 'public', score: 0.72 },
];
```

**Visual: parsing demo, layout-aware text** (`assets/js/viz/topics/advanced-rag-concepts.js`)

Original:

```js
const LAYOUT = `# AWS Inspector Integration
## Authentication
The integration uses AWS STS AssumeRole to obtain temporary credentials.
## Configuration
| Parameter | Description |
| Region | AWS region |
| Role ARN | IAM role |
| Access Key | AWS access key |
## Workflow
[figure: 3 boxes with arrows]
| Plugin ID | Severity |
| 10001 | Critical |
| 10002 | High |`;
```

Replacement:

```js
const LAYOUT = `# Lumo Buds Pro Specifications
## Connectivity
The earbuds use Bluetooth 5.3 and reconnect to the last paired device automatically.
## Controls
| Action | How to do it |
| Pairing mode | Hold both buttons for 3 seconds |
| Reset | Hold the case button for 10 seconds |
| Power off | Hold both buttons for 8 seconds |
## Workflow
[figure: 3 boxes with arrows]
| Model | Battery life |
| LB-1 | 6 hours |
| LB-PRO-2 | 8 hours |`;
```

**Visual: parsing demo, questions** (`assets/js/viz/topics/advanced-rag-concepts.js`)

Original:

```js
const PARSE_QS = [
  { key: 'auth', q: 'How does the integration authenticate?' },
  { key: 'role', q: 'Which parameter holds the IAM role?' },
  { key: 'sev', q: 'What is the severity of plugin 10002?' },
  { key: 'flow', q: 'What comes after STS Validation?' },
];
```

Replacement:

```js
const PARSE_QS = [
  { key: 'auth', q: 'Which Bluetooth version do the earbuds use?' },
  { key: 'role', q: 'How long do I hold both buttons to start pairing?' },
  { key: 'sev', q: 'What is the battery life of LB-PRO-2?' },
  { key: 'flow', q: 'What comes after Bluetooth pairing?' },
];
```

## B2. #2 Prompting: the structured-output validator and the rest of the guide

### `prompting-and-model-capabilities`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| Few-shot prompting: when should you use it? (constant 114) | `Categorizing security vulnerabilities.` | `Prioritizing support tickets.` |
| Few-shot prompting: when should you use it? (constant 116) | `For example, in a vulnerability management application, you could provide examples of how different vulnerability descriptions should be classified as Critical, High, Medium, or Low.` | `For example, in a customer-support application, you could provide examples of how different customer messages should be classified as Urgent, High, Normal, or Low.` |
| Structured outputs: real-world example (constant 167) | `Imagine an AI-powered security vulnerability analyzer.` | `Imagine an AI-powered support-ticket analyzer.` |
| What is function calling? (constant 190) | `Create a Jira ticket.` | `Create a support ticket.` |
| Function calling vs structured outputs (table) (constant 250) | `Example: Create a Jira ticket` | `Example: Create a support ticket` |
| Function calling vs structured outputs (table) (constant 251) | `Example: Extract Jira ticket details` | `Example: Extract order details from a customer email` |
| Distillation: practical example (constant 812) | `Suppose you have a powerful teacher model that can analyze security vulnerabilities.` | `Suppose you have a powerful teacher model that can analyze product reviews.` |
| Distillation: practical example (constant 815) | `Collect representative vulnerability descriptions.` | `Collect representative product reviews.` |
| 13. Heading (anchor changes, see “How to apply”) (constant 825) | `13. Real-world example: Build an AI-powered vulnerability assistant` | `13. Real-world example: Build an AI-powered customer-support assistant` |
| 13. Real-world example (constant 826) | `Imagine building an assistant that allows engineers to ask questions about vulnerabilities, assets, and security findings.` | `Imagine building an assistant that allows customers to ask questions about their orders, products, and delivery problems.` |
| 13. Real-world example (architecture) (constant 831) | `AI Vulnerability Assistant` | `AI Customer-Support Assistant` |
| 13. Real-world example (architecture) (constant 835) | `Provides examples of vulnerability classification and incident creation.` | `Provides examples of ticket prioritization and ticket creation.` |
| 13. Real-world example (architecture) (constant 837) | `Calls internal APIs to retrieve vulnerabilities and create incidents.` | `Calls internal APIs to look up orders and create tickets.` |
| 13. Real-world example (architecture) (constant 839) | `Returns vulnerability information in a predefined JSON schema.` | `Returns order information in a predefined JSON schema.` |

**Code block: Structured outputs: real-world example (input)** (block `482adf22`)

Original:

```text
CVE-2026-12345 affects a server.
The vulnerability has a critical severity.
```

Replacement:

```text
Order A-10293 arrived damaged.
The customer is asking for a refund.
```

**Code block: Structured outputs: real-world example (output)** (block `b62a4f71`)

Original:

```text
{
  "cve": "CVE-2026-12345",
  "severity": "Critical",
  "asset_type": "Server",
  "requires_attention": true
}
```

Replacement:

```text
{
  "order_id": "A-10293",
  "issue": "damaged_item",
  "requested_action": "refund",
  "requires_attention": true
}
```

**Code block: Function calling: real-world applications** (block `9cae2114`)

Original:

```text
search_knowledge_base()
get_vulnerability_details()
get_asset_information()
create_incident()
update_ticket_status()
```

Replacement:

```text
search_knowledge_base()
get_order_status()
get_customer_profile()
create_support_ticket()
update_ticket_status()
```

**Code block: Fine-tuning vs prompting: Approach A** (block `53335dd7`)

Original:

```text
You are an assistant specializing in
ServiceNow Vulnerability Response.

Understand these terms:

VIT = Vulnerable Item
TPE = Third Party Entry
VR = Vulnerability Response

When answering questions, use these
definitions.
```

Replacement:

```text
You are an assistant specializing in
Corner Shop returns.

Understand these terms:

RMA = Return Merchandise Authorization
DOA = Dead On Arrival
RTS = Return To Sender

When answering questions, use these
definitions.
```

**Code block: Fine-tuning vs prompting: Approach B** (block `45e9a936`)

Original:

```text
{
  "input": "What is a VIT?",
  "output": "A Vulnerable Item represents..."
}
```

Replacement:

```text
{
  "input": "What is an RMA?",
  "output": "A Return Merchandise Authorization is..."
}
```

**Code block: What is a LoRA adapter?** (block `fc4b8779`)

Original:

```text
Base Model:
    Llama-3-8B

LoRA Adapter:
    servicenow-vr-adapter
```

Replacement:

```text
Base Model:
    Llama-3-8B

LoRA Adapter:
    cornershop-returns-adapter
```

**Code block: 13. Real-world example (user request)** (block `a99c821a`)

Original:

```text
User:
Find all critical vulnerabilities
affecting my production servers.

Also, create an incident for the
most severe vulnerability.
```

Replacement:

```text
User:
Find all my orders delayed by
more than 7 days.

Also, open a support ticket for
the one delayed the longest.
```

**Visual** (`assets/js/viz/topics/prompting-and-model-capabilities.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: assistant flow, user node | `label: 'Engineer', sub: 'asks a question'` | `label: 'Customer', sub: 'asks a question'` |
| Visual: assistant flow, API node | `sub: 'vulns · incidents'` | `sub: 'orders · tickets'` |
| Visual: assistant flow, step 1 | `body: 'The engineer types: “Find all critical vulnerabilities affecting my production servers. Also, create an incident for the most severe vulnerability.”'` | `body: 'The customer types: “Find all my orders delayed by more than 7 days. Also, open a support ticket for the one delayed the longest.”'` |
| Visual: assistant flow, step 2 | `a few examples of classification and incident creation, and the tool definitions.` | `a few examples of ticket prioritization and ticket creation, and the tool definitions.` |
| Visual: assistant flow, step 4 | `It returns a tool call such as get_vulnerability_details(severity="Critical", environment="production") — a request, not an action.` | `It returns a tool call such as get_orders(status="delayed", min_days=7) — a request, not an action.` |
| Visual: assistant flow, step 5 | `enforces the engineer’s permissions, calls the internal API` | `enforces the customer’s permissions, calls the internal API` |
| Visual: assistant flow, step 6 | `The model now requests create_incident(…) — a sensitive action, so the app asks the engineer to confirm before running it.` | `The model now requests create_support_ticket(…) — a sensitive action, so the app asks the customer to confirm before running it.` |
| Visual: assistant flow, step 7 | `body: 'The findings come back as JSON that matches a predefined schema,` | `body: 'The order details come back as JSON that matches a predefined schema,` |
| Visual: assistant flow, diagram label | `label="AI vulnerability assistant architecture"` | `label="AI customer-support assistant architecture"` |
| Visual: structured-output validator, example picker | `{ value: 'cve', label: 'CVE analyzer' }` | `{ value: 'ticket', label: 'Ticket analyzer' }` |

**Visual: structured-output validator, second example (schema, presets, tries, rule and fact checks)** (`assets/js/viz/topics/prompting-and-model-capabilities.js`)

Original:

```js
  cve: {
    source: 'CVE-2026-12345 affects a server. The vulnerability has a critical severity.',
    schema: {
      type: 'object',
      properties: {
        cve: { type: 'string', pattern: '^CVE-\\d{4}-\\d{4,}$' },
        severity: { type: 'string', enum: ['Critical', 'High', 'Medium', 'Low'] },
        asset_type: { type: 'string' },
        requires_attention: { type: 'boolean' },
      },
      required: ['cve', 'severity', 'asset_type', 'requires_attention'],
      additionalProperties: false,
    },
    presets: {
      text: 'CVE-2026-12345 is a critical issue on a\nserver and needs attention.',
      json: '{\n  "id": "CVE-2026-12345",\n  "severity": "critical",\n  "asset": "server",\n  "requires_attention": "yes"\n}',
      schema: '{\n  "cve": "CVE-2026-12345",\n  "severity": "Critical",\n  "asset_type": "Server",\n  "requires_attention": true\n}',
    },
    tries: [
      { label: 'Valid schema, wrong fact', value: '{\n  "cve": "CVE-2026-12345",\n  "severity": "Low",\n  "asset_type": "Server",\n  "requires_attention": false\n}' },
      { label: 'Break a business rule', value: '{\n  "cve": "CVE-2026-12345",\n  "severity": "Critical",\n  "asset_type": "Server",\n  "requires_attention": false\n}' },
    ],
    rules: (v) => (['Critical', 'High'].includes(v.severity) && !v.requires_attention ? ['Critical/High findings must set requires_attention = true'] : []),
    facts: (v, src) => {
      const s = src.toLowerCase();
      const e = [];
      if (!s.includes(v.cve.toLowerCase())) e.push(`${v.cve} is not in the source`);
      if (!s.includes(v.severity.toLowerCase())) e.push(`the source does not call it “${v.severity}”`);
      if (!s.includes(v.asset_type.toLowerCase())) e.push(`asset “${v.asset_type}” is not in the source`);
      return e;
    },
  },
```

Replacement:

```js
  ticket: {
    source: 'Order A-10293 arrived damaged. The customer is asking for a refund.',
    schema: {
      type: 'object',
      properties: {
        order_id: { type: 'string', pattern: '^A-\\d{5}$' },
        issue: { type: 'string', enum: ['damaged_item', 'late_delivery', 'wrong_item', 'missing_item'] },
        requested_action: { type: 'string', enum: ['refund', 'replacement', 'store_credit'] },
        requires_attention: { type: 'boolean' },
      },
      required: ['order_id', 'issue', 'requested_action', 'requires_attention'],
      additionalProperties: false,
    },
    presets: {
      text: 'Order A-10293 arrived damaged and the\ncustomer wants a refund. Needs attention.',
      json: '{\n  "id": "A-10293",\n  "issue": "damaged",\n  "action": "refund",\n  "requires_attention": "yes"\n}',
      schema: '{\n  "order_id": "A-10293",\n  "issue": "damaged_item",\n  "requested_action": "refund",\n  "requires_attention": true\n}',
    },
    tries: [
      { label: 'Valid schema, wrong fact', value: '{\n  "order_id": "A-10293",\n  "issue": "late_delivery",\n  "requested_action": "refund",\n  "requires_attention": true\n}' },
      { label: 'Break a business rule', value: '{\n  "order_id": "A-10293",\n  "issue": "damaged_item",\n  "requested_action": "refund",\n  "requires_attention": false\n}' },
    ],
    rules: (v) => (v.requested_action === 'refund' && !v.requires_attention ? ['refund requests must set requires_attention = true'] : []),
    facts: (v, src) => {
      const s = src.toLowerCase();
      // enum values are codes, so check the words the source would use for each
      const said = { damaged_item: 'damaged', late_delivery: 'late', wrong_item: 'wrong item', missing_item: 'missing', refund: 'refund', replacement: 'replacement', store_credit: 'store credit' };
      const e = [];
      if (!s.includes(v.order_id.toLowerCase())) e.push(`${v.order_id} is not in the source`);
      if (!s.includes(said[v.issue])) e.push(`the source does not describe a ${v.issue.replace('_', ' ')}`);
      if (!s.includes(said[v.requested_action])) e.push(`the customer did not ask for “${v.requested_action}”`);
      return e;
    },
  },
```

## B3. #5 RAG optimization: GraphRAG, agentic RAG, metric examples and the Ragas samples

### `rag-optimization`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| First understand a knowledge graph (Document 1) (constant 179) | `Alex works at Northwind Labs.` | `Nora Quinn wrote the novel Silent Harbor.` |
| First understand a knowledge graph (Document 2) (constant 181) | `Northwind Labs develops ServiceNow applications.` | `Silent Harbor was adapted into a movie called Low Tide.` |
| First understand a knowledge graph (Document 3) (constant 183) | `ServiceNow applications integrate with AWS Security Hub.` | `Low Tide won the Audience Award at the Lisbon Film Festival.` |
| First understand a knowledge graph (question) (constant 191) | `"How is Alex indirectly connected to AWS Security Hub?"` | `"How is Nora Quinn indirectly connected to the Lisbon Film Festival?"` |
| How Microsoft GraphRAG works: 1. Entity extraction (constant 228) | `Alex → Person` | `Nora Quinn → Person` |
| How Microsoft GraphRAG works: 1. Entity extraction (constant 229) | `Northwind Labs → Organization` | `Silent Harbor → Novel` |
| How Microsoft GraphRAG works: 3. Community detection (constant 239) | `Community A: Employees and organizations.` | `Community A: Writers and books.` |
| How Microsoft GraphRAG works: 3. Community detection (constant 240) | `Community B: Products and technologies.` | `Community B: Movies.` |
| How Microsoft GraphRAG works: 3. Community detection (constant 241) | `Community C: Security integrations.` | `Community C: Festivals and awards.` |
| GraphRAG search strategies (constant 258) | `"Who works on AWS Security Hub?" → Local Search.` | `"Which movies are based on Nora Quinn's novels?" → Local Search.` |
| GraphRAG search strategies (constant 259) | `"What are the major technologies used across our organization?" → Global Search.` | `"What themes are common across the festival's award-winning films?" → Global Search.` |
| GraphRAG search strategies (constant 260) | `"How does a particular employee's work connect to broader technology initiatives?" → DRIFT-style exploration.` | `"How does one writer's work connect to wider trends in festival movies?" → DRIFT-style exploration.` |
| GraphRAG search strategies (constant 261) | `"What does the AWS Inspector integration do?" → Basic Search may be sufficient.` | `"What is Silent Harbor about?" → Basic Search may be sufficient.` |
| Agentic RAG: understand with an example (constant 287) | `"Compare AWS Inspector and Tenable vulnerability findings and identify which vulnerabilities exist in both systems."` | `"Compare TelcoOne's and Wavelink's roaming plans and list the countries where both plans include roaming at no extra cost."` |
| Agentic RAG: understand with an example (constant 289) | `Searches for AWS Inspector information.` | `Searches for TelcoOne information.` |
| Agentic RAG: understand with an example (constant 290) | `Searches for Tenable information.` | `Searches for Wavelink information.` |
| Agentic RAG: understand with an example (constant 295) | `Understand that the question requires comparing two systems.` | `Understand that the question requires comparing two carriers.` |
| Agentic RAG: understand with an example (constant 296) | `Decide to search AWS Inspector documentation.` | `Decide to search TelcoOne documentation.` |
| Agentic RAG: understand with an example (constant 297) | `Decide to search Tenable documentation.` | `Decide to search Wavelink documentation.` |
| Agentic RAG: understand with an example (constant 298) | `Check whether the retrieved results contain vulnerability identifiers.` | `Check whether the retrieved results contain country lists.` |
| Agentic RAG: understand with an example (constant 300) | `Extract CVE identifiers from both sources.` | `Extract the country names from both sources.` |
| Agentic RAG: understand with an example (constant 301) | `Compare the identifiers.` | `Compare the two lists.` |
| Recall@K: example (constant 547) | `"How does AWS Inspector identify vulnerable container images?"` | `"How do noise-cancelling headphones block outside sound?"` |
| What is MRR? (constant 637) | `"What is the process for creating a new AWS Inspector integration?"` | `"How do I reset my account password?"` |
| What is MRR? (rank 1) (constant 643) | `General AWS documentation` | `General account overview` |
| What is MRR? (rank 2) (constant 646) | `AWS Security Hub configuration` | `Two-factor authentication setup` |
| What is MRR? (rank 3) (constant 649) | `AWS Inspector integration guide` | `Reset your password` |
| What is MRR? (rank 4) (constant 652) | `AWS credentials documentation` | `Account recovery options` |
| What is MRR? (rank 5) (constant 655) | `Integration troubleshooting` | `Sign-in troubleshooting` |
| Why do we need nDCG? (constant 717) | `"Explain AWS Inspector container vulnerability scanning."` | `"Explain how to cook rice on the stove."` |
| Why do we need nDCG? (grade 3) (constant 721) | `Document A: Directly explains container vulnerability scanning.` | `Document A: A step-by-step guide to cooking rice on the stove.` |
| Why do we need nDCG? (grade 2) (constant 722) | `Document B: Explains AWS Inspector generally.` | `Document B: Explains rice varieties and how to cook them.` |
| Why do we need nDCG? (grade 1) (constant 723) | `Document C: Mentions container images briefly.` | `Document C: Weeknight dinner ideas that mention rice once.` |
| Why do we need nDCG? (grade 0) (constant 724) | `Document D: Discusses unrelated AWS services.` | `Document D: An unrelated chocolate-cake recipe.` |
| Why do we need nDCG? (grade 2) (constant 725) | `Document E: Explains AWS vulnerability management.` | `Document E: Explains cooking grains: rice, quinoa, and oats.` |
| 11. Understanding all evaluation metrics together (constant 837) | `"Explain the AWS Inspector integration architecture, including authentication, finding retrieval, vulnerability mapping, and synchronization."` | `"Explain how returning an online order works, including eligibility, sending the item back, refund timing, and store credit."` |
| Example evaluation dataset (constant 907) | `Suppose you have a RAG application that answers questions about internal company documentation.` | `Suppose you have a RAG application that answers questions from a biology textbook.` |

**Code block: First understand a knowledge graph (graph)** (block `eb3d547a`)

Original:

```text
Alex
  |
  | WORKS_AT
  v
Northwind Labs
  |
  | DEVELOPS
  v
ServiceNow Applications
  |
  | INTEGRATES_WITH
  v
AWS Security Hub
```

Replacement:

```text
Nora Quinn
  |
  | WROTE
  v
Silent Harbor
  |
  | ADAPTED_INTO
  v
Low Tide
  |
  | WON_AWARD_AT
  v
Lisbon Film Festival
```

**Code block: Why traditional RAG struggles here** (block `76d8755e`)

Original:

```text
Chunk 1:
Alex works at Northwind Labs.

Chunk 2:
Northwind Labs develops ServiceNow applications.

Chunk 3:
ServiceNow applications integrate with AWS Security Hub.
```

Replacement:

```text
Chunk 1:
Nora Quinn wrote the novel Silent Harbor.

Chunk 2:
Silent Harbor was adapted into a movie called Low Tide.

Chunk 3:
Low Tide won the Audience Award at the Lisbon Film Festival.
```

**Code block: How Microsoft GraphRAG works: 1. Entity extraction** (block `8466905e`)

Original:

```text
Alex works at Northwind Labs.
```

Replacement:

```text
Nora Quinn wrote the novel Silent Harbor.
```

**Code block: How Microsoft GraphRAG works: 2. Relationship extraction** (block `3d5f4b2c`)

Original:

```text
Alex --WORKS_AT--> Northwind Labs
```

Replacement:

```text
Nora Quinn --WROTE--> Silent Harbor
```

**Code block: Important concepts in agentic RAG (planning)** (block `7f12c067`)

Original:

```text
Task: Compare two vulnerability platforms.

Plan:
1. Retrieve AWS Inspector details.
2. Retrieve Tenable details.
3. Extract CVE identifiers.
4. Compare the results.
5. Generate a summary.
```

Replacement:

```text
Task: Compare two roaming plans.

Plan:
1. Retrieve TelcoOne details.
2. Retrieve Wavelink details.
3. Extract country lists.
4. Compare the results.
5. Generate a summary.
```

**Code block: Important concepts in agentic RAG (self-reflection)** (block `dc4c365d`)

Original:

```text
First search:
Retrieved AWS Inspector information.

Evaluation:
Tenable information is missing.

Second search:
Retrieve Tenable information.

Evaluation:
Both sources are available.

Continue:
Generate comparison.
```

Replacement:

```text
First search:
Retrieved TelcoOne information.

Evaluation:
Wavelink information is missing.

Second search:
Retrieve Wavelink information.

Evaluation:
Both sources are available.

Continue:
Generate comparison.
```

**Code block: Example evaluation dataset (two samples: the first answer leaves out one fact; the second is complete)** (block `3532e9fe`)

Original:

```text
dataset = {
    "user_input": [
        "What is AWS Inspector?",
        "How does AWS authentication work?"
    ],

    "retrieved_contexts": [
        [
            "AWS Inspector scans workloads for vulnerabilities.",
            "AWS Inspector integrates with Security Hub."
        ],
        [
            "AWS integrations support access keys and role-based authentication."
        ]
    ],

    "response": [
        "AWS Inspector identifies vulnerabilities in workloads.",
        "AWS authentication supports access keys and role assumption."
    ],

    "reference": [
        "AWS Inspector identifies vulnerabilities in workloads and can integrate with Security Hub.",
        "AWS authentication supports access keys and role assumption."
    ]
}
```

Replacement:

```text
dataset = {
    "user_input": [
        "What is photosynthesis?",
        "How do plants take in water?"
    ],

    "retrieved_contexts": [
        [
            "Photosynthesis converts light energy into chemical energy.",
            "Photosynthesis takes place in chloroplasts."
        ],
        [
            "Plants take in water through their roots."
        ]
    ],

    "response": [
        "Photosynthesis converts light energy into chemical energy.",
        "Plants take in water through their roots."
    ],

    "reference": [
        "Photosynthesis converts light energy into chemical energy and takes place in chloroplasts.",
        "Plants take in water through their roots."
    ]
}
```

**Code block: Example Ragas evaluation** (block `a1c5f1e8`)

Original:

```text
from ragas import EvaluationDataset, evaluate
from ragas.metrics import (
    LLMContextPrecisionWithReference,
    LLMContextRecall,
    Faithfulness,
    AnswerRelevancy
)

evaluation_dataset = EvaluationDataset.from_list([
    {
        "user_input": "What is AWS Inspector?",
        "retrieved_contexts": [
            "AWS Inspector scans workloads for vulnerabilities.",
            "AWS Inspector integrates with Security Hub."
        ],
        "response": "AWS Inspector identifies vulnerabilities in workloads.",
        "reference": (
            "AWS Inspector identifies vulnerabilities in workloads "
            "and can integrate with Security Hub."
        )
    }
])

results = evaluate(
    dataset=evaluation_dataset,
    metrics=[
        LLMContextPrecisionWithReference(),
        LLMContextRecall(),
        Faithfulness(),
        AnswerRelevancy()
    ]
)

print(results)
```

Replacement:

```text
from ragas import EvaluationDataset, evaluate
from ragas.metrics import (
    LLMContextPrecisionWithReference,
    LLMContextRecall,
    Faithfulness,
    AnswerRelevancy
)

evaluation_dataset = EvaluationDataset.from_list([
    {
        "user_input": "What is photosynthesis?",
        "retrieved_contexts": [
            "Photosynthesis converts light energy into chemical energy.",
            "Photosynthesis takes place in chloroplasts."
        ],
        "response": "Photosynthesis converts light energy into chemical energy.",
        "reference": (
            "Photosynthesis converts light energy into chemical energy "
            "and takes place in chloroplasts."
        )
    }
])

results = evaluate(
    dataset=evaluation_dataset,
    metrics=[
        LLMContextPrecisionWithReference(),
        LLMContextRecall(),
        Faithfulness(),
        AnswerRelevancy()
    ]
)

print(results)
```

**Visual** (`assets/js/viz/topics/rag-optimization.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: GraphRAG answer, graph mode | `'Alex works at Northwind Labs, which develops ServiceNow applications that integrate with AWS Security Hub.'` | `'Nora Quinn wrote Silent Harbor, which was adapted into the movie Low Tide, which won the Audience Award at the Lisbon Film Festival.'` |
| Visual: GraphRAG answer, top 2 | `'The LLM sees “Alex works at Northwind Labs” and “ServiceNow applications integrate with AWS Security Hub”, but the bridge — Northwind Labs develops ServiceNow applications — ranked last.` | `'The LLM sees “Nora Quinn wrote the novel Silent Harbor” and “Low Tide won the Audience Award at the Lisbon Film Festival”, but the bridge — Silent Harbor was adapted into a movie called Low Tide — ranked last.` |
| Visual: GraphRAG answer, top 1 | `'Only “Alex works at Northwind Labs” was retrieved. Nothing links Northwind Labs to AWS Security Hub.'` | `'Only “Nora Quinn wrote the novel Silent Harbor” was retrieved. Nothing links Silent Harbor to the Lisbon Film Festival.'` |
| Visual: GraphRAG note | `(Alex → Person, Northwind Labs → Organization)` | `(Nora Quinn → Person, Silent Harbor → Novel)` |
| Visual: agentic question | `const AG_QUESTION = 'Compare AWS Inspector and Tenable vulnerability findings and identify which vulnerabilities exist in both systems.';` | `const AG_QUESTION = 'Compare TelcoOne’s and Wavelink’s roaming plans and list the countries where both plans include roaming at no extra cost.';` |
| Visual: agentic iteration-limit message | `return a partial answer that says the Tenable evidence is missing, or ask the user.` | `return a partial answer that says the Wavelink evidence is missing, or ask the user.` |
| Visual: agentic chip component (renamed: the chips now hold countries) | `function CveChips({ ids, tone: t }) {` | `function ListChips({ ids, tone: t }) {` |
| Visual: agentic evidence note | `<p class="v-note">CVE IDs are illustrative placeholders.</p>` | `<p class="v-note">Country lists are illustrative.</p>` |
| Visual: agentic outcome, fixed pipeline | `'The fixed pipeline never checked whether the Tenable results contained identifiers, so it could not complete the comparison.'` | `'The fixed pipeline never checked whether the Wavelink results contained a country list, so it could not complete the comparison.'` |
| Visual: metrics lab, Recall@K query | `query: 'How does AWS Inspector identify vulnerable container images?'` | `query: 'How do noise-cancelling headphones block outside sound?'` |

**Visual: GraphRAG data (question, documents, graph, communities, hops, search strategies; node ids renamed with every reference)** (`assets/js/viz/topics/rag-optimization.js`)

Original:

```js
const G_QUESTION = 'How is Alex indirectly connected to AWS Security Hub?';
const G_DOCS = [
  { id: 'd1', name: 'Document 1', text: 'Alex works at Northwind Labs.', sim: 0.72, edge: 'alex>northwind', triple: ['Alex', 'WORKS_AT', 'Northwind Labs'], nodes: ['alex', 'northwind'] },
  { id: 'd2', name: 'Document 2', text: 'Northwind Labs develops ServiceNow applications.', sim: 0.41, edge: 'northwind>snow', triple: ['Northwind Labs', 'DEVELOPS', 'ServiceNow applications'], nodes: ['northwind', 'snow'] },
  { id: 'd3', name: 'Document 3', text: 'ServiceNow applications integrate with AWS Security Hub.', sim: 0.68, edge: 'snow>aws', triple: ['ServiceNow applications', 'INTEGRATES_WITH', 'AWS Security Hub'], nodes: ['snow', 'aws'] },
];
const G_BY_SIM = [...G_DOCS].sort((a, b) => b.sim - a.sim);
const G_NODES = [
  { id: 'alex', x: 112, y: 62, w: 150, label: 'Alex', sub: 'Person', icon: 'user', tone: PALETTE[0] },
  { id: 'northwind', x: 362, y: 204, w: 172, label: 'Northwind Labs', sub: 'Organization', icon: 'building-2', tone: PALETTE[0] },
  { id: 'snow', x: 628, y: 62, w: 238, label: 'ServiceNow applications', sub: 'Product', icon: 'boxes', tone: PALETTE[1] },
  { id: 'aws', x: 872, y: 204, w: 204, label: 'AWS Security Hub', sub: 'Security service', icon: 'shield', tone: PALETTE[2] },
];
const G_COMMUNITIES = [
  { label: 'Community A · employees & organizations', color: PALETTE[0] },
  { label: 'B · products & technologies', color: PALETTE[1] },
  { label: 'C · security integrations', color: PALETTE[2] },
];
const G_HOPS = [
  { nodes: ['alex', 'aws'], edges: [], text: 'Match the entities named in the question: Alex and AWS Security Hub.' },
  { nodes: ['alex', 'northwind', 'aws'], edges: ['alex>northwind'], text: 'Hop 1 — Alex WORKS_AT Northwind Labs.' },
  { nodes: ['alex', 'northwind', 'snow', 'aws'], edges: ['alex>northwind', 'northwind>snow'], text: 'Hop 2 — Northwind Labs DEVELOPS ServiceNow applications.' },
  { nodes: ['alex', 'northwind', 'snow', 'aws'], edges: ['alex>northwind', 'northwind>snow', 'snow>aws'], text: 'Hop 3 — ServiceNow applications INTEGRATES_WITH AWS Security Hub. Path complete.' },
];
const G_SEARCH = [
  { q: 'Who works on AWS Security Hub?', type: 'Local Search', purpose: 'Investigate specific entities and their relationships.', uses: 'entities + relationships' },
  { q: 'What are the major technologies used across our organization?', type: 'Global Search', purpose: 'Understand themes and patterns across the entire dataset.', uses: 'community summaries' },
  { q: 'How does a particular employee’s work connect to broader technology initiatives?', type: 'DRIFT Search', purpose: 'Combine local exploration with community-level information.', uses: 'entities + community reports' },
  { q: 'What does the AWS Inspector integration do?', type: 'Basic Search', purpose: 'Traditional vector-based retrieval may be sufficient.', uses: 'text chunks' },
```

Replacement:

```js
const G_QUESTION = 'How is Nora Quinn indirectly connected to the Lisbon Film Festival?';
const G_DOCS = [
  { id: 'd1', name: 'Document 1', text: 'Nora Quinn wrote the novel Silent Harbor.', sim: 0.72, edge: 'nora>harbor', triple: ['Nora Quinn', 'WROTE', 'Silent Harbor'], nodes: ['nora', 'harbor'] },
  { id: 'd2', name: 'Document 2', text: 'Silent Harbor was adapted into a movie called Low Tide.', sim: 0.41, edge: 'harbor>tide', triple: ['Silent Harbor', 'ADAPTED_INTO', 'Low Tide'], nodes: ['harbor', 'tide'] },
  { id: 'd3', name: 'Document 3', text: 'Low Tide won the Audience Award at the Lisbon Film Festival.', sim: 0.68, edge: 'tide>festival', triple: ['Low Tide', 'WON_AWARD_AT', 'Lisbon Film Festival'], nodes: ['tide', 'festival'] },
];
const G_BY_SIM = [...G_DOCS].sort((a, b) => b.sim - a.sim);
const G_NODES = [
  { id: 'nora', x: 112, y: 62, w: 150, label: 'Nora Quinn', sub: 'Person', icon: 'user', tone: PALETTE[0] },
  { id: 'harbor', x: 362, y: 204, w: 172, label: 'Silent Harbor', sub: 'Novel', icon: 'book-open', tone: PALETTE[0] },
  { id: 'tide', x: 628, y: 62, w: 238, label: 'Low Tide', sub: 'Movie', icon: 'play', tone: PALETTE[1] },
  { id: 'festival', x: 872, y: 204, w: 204, label: 'Lisbon Film Festival', sub: 'Film festival', icon: 'star', tone: PALETTE[2] },
];
const G_COMMUNITIES = [
  { label: 'Community A · writers & books', color: PALETTE[0] },
  { label: 'B · movies', color: PALETTE[1] },
  { label: 'C · festivals & awards', color: PALETTE[2] },
];
const G_HOPS = [
  { nodes: ['nora', 'festival'], edges: [], text: 'Match the entities named in the question: Nora Quinn and the Lisbon Film Festival.' },
  { nodes: ['nora', 'harbor', 'festival'], edges: ['nora>harbor'], text: 'Hop 1 — Nora Quinn WROTE Silent Harbor.' },
  { nodes: ['nora', 'harbor', 'tide', 'festival'], edges: ['nora>harbor', 'harbor>tide'], text: 'Hop 2 — Silent Harbor ADAPTED_INTO Low Tide.' },
  { nodes: ['nora', 'harbor', 'tide', 'festival'], edges: ['nora>harbor', 'harbor>tide', 'tide>festival'], text: 'Hop 3 — Low Tide WON_AWARD_AT Lisbon Film Festival. Path complete.' },
];
const G_SEARCH = [
  { q: 'Which movies are based on Nora Quinn’s novels?', type: 'Local Search', purpose: 'Investigate specific entities and their relationships.', uses: 'entities + relationships' },
  { q: 'What themes are common across the festival’s award-winning films?', type: 'Global Search', purpose: 'Understand themes and patterns across the entire dataset.', uses: 'community summaries' },
  { q: 'How does one writer’s work connect to wider trends in festival movies?', type: 'DRIFT Search', purpose: 'Combine local exploration with community-level information.', uses: 'entities + community reports' },
  { q: 'What is Silent Harbor about?', type: 'Basic Search', purpose: 'Traditional vector-based retrieval may be sufficient.', uses: 'text chunks' },
```

**Visual: agentic plan, evidence lists and both scripts** (`assets/js/viz/topics/rag-optimization.js`)

Original:

```js
const AG_PLAN = ['Retrieve AWS Inspector details', 'Retrieve Tenable details', 'Extract CVE identifiers', 'Compare the results', 'Generate a summary'];
const INSPECTOR = ['CVE-A', 'CVE-B', 'CVE-C'];
const TENABLE = ['CVE-B', 'CVE-C', 'CVE-D'];
const BOTH = INSPECTOR.filter((c) => TENABLE.includes(c));
const AGENTIC_SCRIPT = [
  { kind: 'plan', title: 'Plan the task', body: 'A comparison of two systems → five sub-tasks (see the plan).', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “AWS Inspector vulnerability findings”', body: 'Inspector findings list CVE-A, CVE-B, CVE-C.', ev: 'inspector', done: 1 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Tenable information is missing → search again.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 2, title: 'Search “Tenable vulnerability findings”', body: 'Only a Tenable product overview — no vulnerability identifiers.' },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'No CVE identifiers for Tenable → rewrite the query.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 3, title: 'Search “Tenable scan results CVE IDs”', body: 'Tenable findings list CVE-B, CVE-C, CVE-D.', ev: 'tenable', done: 2 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Both sources list CVE identifiers → continue.', llm: 1, done: 3, ok: true },
  { kind: 'tool', tool: 'python', title: 'Compare identifiers (Python tool)', body: 'set(inspector) & set(tenable) → {CVE-B, CVE-C}', ev: 'both', done: 4 },
  { kind: 'answer', title: 'Answer with evidence and citations', body: 'CVE-B and CVE-C appear in both AWS Inspector [1] and Tenable [2] findings.', llm: 1, done: 5, complete: true },
];
const TRADITIONAL_SCRIPT = [
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “AWS Inspector”', body: 'Inspector findings list CVE-A, CVE-B, CVE-C.', ev: 'inspector' },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “Tenable”', body: 'Only a Tenable product overview — no vulnerability identifiers.' },
  { kind: 'answer', title: 'Generate once from whatever was retrieved', body: 'Lists the Inspector CVEs but cannot say which also appear in Tenable — nothing checked whether the evidence was sufficient.', llm: 1, complete: false },
];
```

Replacement:

```js
const AG_PLAN = ['Retrieve TelcoOne details', 'Retrieve Wavelink details', 'Extract country lists', 'Compare the results', 'Generate a summary'];
const TELCOONE = ['Spain', 'France', 'Italy'];
const WAVELINK = ['France', 'Italy', 'Portugal'];
const BOTH = TELCOONE.filter((c) => WAVELINK.includes(c));
const AGENTIC_SCRIPT = [
  { kind: 'plan', title: 'Plan the task', body: 'A comparison of two carriers → five sub-tasks (see the plan).', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “TelcoOne roaming countries”', body: 'TelcoOne’s plan lists Spain, France, Italy.', ev: 'telcoone', done: 1 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Wavelink information is missing → search again.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 2, title: 'Search “Wavelink roaming countries”', body: 'Only a Wavelink marketing page — no country list.' },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'No country list for Wavelink → rewrite the query.', llm: 1 },
  { kind: 'search', tool: 'vector', iter: 3, title: 'Search “Wavelink roaming country list”', body: 'Wavelink’s plan lists France, Italy, Portugal.', ev: 'wavelink', done: 2 },
  { kind: 'check', title: 'Is there sufficient evidence?', body: 'Both sources list countries → continue.', llm: 1, done: 3, ok: true },
  { kind: 'tool', tool: 'python', title: 'Compare the lists (Python tool)', body: 'set(telcoone) & set(wavelink) → {France, Italy}', ev: 'both', done: 4 },
  { kind: 'answer', title: 'Answer with evidence and citations', body: 'France and Italy are in both the TelcoOne [1] and Wavelink [2] roaming lists.', llm: 1, done: 5, complete: true },
];
const TRADITIONAL_SCRIPT = [
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “TelcoOne”', body: 'TelcoOne’s plan lists Spain, France, Italy.', ev: 'telcoone' },
  { kind: 'search', tool: 'vector', iter: 1, title: 'Search “Wavelink”', body: 'Only a Wavelink marketing page — no country list.' },
  { kind: 'answer', title: 'Generate once from whatever was retrieved', body: 'Lists the TelcoOne countries but cannot say which are also in Wavelink’s plan — nothing checked whether the evidence was sufficient.', llm: 1, complete: false },
];
```

**Visual: agentic evidence panel (the “Wavelink” check replaces includes('Tenable'))** (`assets/js/viz/topics/rag-optimization.js`)

Original:

```js
            <div>AWS Inspector: ${ev.has('inspector') ? html`<${CveChips} ids=${INSPECTOR} tone=${PALETTE[1]} />` : html`<span class="v-muted">—</span>`}</div>
            <div>Tenable: ${ev.has('tenable') ? html`<${CveChips} ids=${TENABLE} tone=${PALETTE[2]} />` : html`<span class="v-muted">${seen.some((s) => s.title.includes('Tenable')) ? 'overview only, no CVE IDs' : '—'}</span>`}</div>
            <div>In both: ${ev.has('both') ? html`<${CveChips} ids=${BOTH} tone=${PALETTE[3]} />` : html`<span class="v-muted">—</span>`}</div>
```

Replacement:

```js
            <div>TelcoOne: ${ev.has('telcoone') ? html`<${ListChips} ids=${TELCOONE} tone=${PALETTE[1]} />` : html`<span class="v-muted">—</span>`}</div>
            <div>Wavelink: ${ev.has('wavelink') ? html`<${ListChips} ids=${WAVELINK} tone=${PALETTE[2]} />` : html`<span class="v-muted">${seen.some((s) => s.title.includes('Wavelink')) ? 'marketing page only, no country list' : '—'}</span>`}</div>
            <div>In both: ${ev.has('both') ? html`<${ListChips} ids=${BOTH} tone=${PALETTE[3]} />` : html`<span class="v-muted">—</span>`}</div>
```

**Visual: metrics lab, MRR query and ranking (first relevant at rank 3)** (`assets/js/viz/topics/rag-optimization.js`)

Original:

```js
query: 'What is the process for creating a new AWS Inspector integration?', missing: 0,
    items: [['General AWS documentation', 0], ['AWS Security Hub configuration', 0], ['AWS Inspector integration guide', 2], ['AWS credentials documentation', 2], ['Integration troubleshooting', 2]] },
```

Replacement:

```js
query: 'How do I reset my account password?', missing: 0,
    items: [['General account overview', 0], ['Two-factor authentication setup', 0], ['Reset your password', 2], ['Account recovery options', 2], ['Sign-in troubleshooting', 2]] },
```

**Visual: metrics lab, nDCG query and grades (3, 2, 1, 0, 2 as before)** (`assets/js/viz/topics/rag-optimization.js`)

Original:

```js
query: 'Explain AWS Inspector container vulnerability scanning.', missing: 0,
    items: [['A · explains container vulnerability scanning', 3], ['B · explains AWS Inspector generally', 2], ['C · mentions container images briefly', 1], ['D · unrelated AWS services', 0], ['E · AWS vulnerability management', 2]] },
```

Replacement:

```js
query: 'Explain how to cook rice on the stove.', missing: 0,
    items: [['A · step-by-step stovetop rice guide', 3], ['B · rice varieties and how to cook them', 2], ['C · dinner ideas that mention rice once', 1], ['D · unrelated chocolate-cake recipe', 0], ['E · cooking grains: rice, quinoa, oats', 2]] },
```

## B4. #7 Agent fundamentals: ReAct with a working timetable, planning, compaction with all five facts

### `agent-fundamentals`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| What is tool calling? (constant 55) | `Create a ServiceNow incident.` | `Rebook a passenger on another flight.` |
| Types of tools (business systems) (constant 109) | `ServiceNow, Jira` | `Booking system, CRM` |
| ReAct: practical example (constant 144) | `Find the latest vulnerability information for CVE-2025-12345 and check whether a patch is available.` | `Find the latest status of flight BL 482 and check whether a later flight has free seats.` |
| ReAct: practical example (iteration 1) (constant 147) | `Think: I need vulnerability information.` | `Think: I need the flight's status.` |
| ReAct: practical example (iteration 1) (constant 148) | `Action: Search vulnerability database.` | `Action: Call the flight-status API.` |
| ReAct: practical example (iteration 1) (constant 149) | `Observation: CVE details retrieved.` | `Observation: BL 482 is cancelled.` |
| ReAct: practical example (iteration 2) (constant 151) | `Think: I need patch information.` | `Think: I need a later flight with free seats.` |
| ReAct: practical example (iteration 2) (constant 152) | `Action: Search vendor security advisory.` | `Action: Search later flights.` |
| ReAct: practical example (iteration 2) (constant 153) | `Observation: Patch version identified.` | `Observation: BL 486 at 12:40 has 4 free seats.` |
| Context engineering in AI agents (constant 557) | `Imagine an agent investigating a vulnerability.` | `Imagine an agent handling a cancelled flight.` |
| Context compaction: example (constant 616) | `Imagine an agent investigating a vulnerability for 30 minutes.` | `Imagine an agent handling a cancelled flight for 30 minutes.` |
| 11. Project (constant 693) | `Project: AI Vulnerability Investigation Agent` | `Project: AI Rebooking Agent` |
| 11. Project (request) (constant 695) | `Investigate a vulnerability, identify affected assets, find remediation options, and prepare a report.` | `Investigate a cancelled flight, identify affected passengers, find rebooking options, and prepare a report.` |
| 11. Step-by-step execution (tool calling) (constant 709) | `Call vulnerability and asset APIs` | `Call booking and flight APIs` |

**Code block: Types of planning (dynamic plan)** (block `990f67bb`)

Original:

```text
Step 1: Search vulnerability.

Step 2: Check patch availability.

If patch exists:
    Retrieve patch instructions.
Else:
    Search for mitigation alternatives.
```

Replacement:

```text
Step 1: Check flight status.

Step 2: Search later flights.

If a seat exists:
    Hold the seat.
Else:
    Search for alternative routes.
```

**Code block: Context compaction: example (history, five facts)** (block `443292e1`)

Original:

```text
Iteration 1: Retrieved vulnerability information.
Iteration 2: Retrieved affected products.
Iteration 3: Retrieved CVSS score.
Iteration 4: Retrieved vendor advisory.
Iteration 5: Retrieved patch version.
...
Iteration 30: Retrieved additional metadata.
```

Replacement:

```text
Iteration 1: Retrieved booking details.
Iteration 2: Retrieved connecting flight.
Iteration 3: Retrieved flight status.
Iteration 4: Retrieved later flights.
Iteration 5: Retrieved seat availability.
...
Iteration 30: Retrieved additional metadata.
```

**Code block: Context compaction: example (before)** (block `144d9d2d`)

Original:

```text
User wants vulnerability investigation.

Tool 1 returned CVE information...
Tool 2 returned affected products...
Tool 3 returned severity...
Tool 4 returned vendor advisory...
Tool 5 returned patch information...
Many more tool outputs...
```

Replacement:

```text
User wants a cancelled flight rebooked.

Tool 1 returned booking details...
Tool 2 returned connecting flight...
Tool 3 returned flight status...
Tool 4 returned later flights...
Tool 5 returned seat availability...
Many more tool outputs...
```

**Code block: Context compaction: example (after)** (block `03a8ad5d`)

Original:

```text
TASK:
Investigate CVE-2025-12345.

FINDINGS:
- Severity: Critical.
- Affected products: Product A and B.
- Vendor advisory: Retrieved.
- Patch: Version 4.2.1.

COMPLETED:
- Vulnerability lookup.
- Vendor advisory lookup.

PENDING:
- Validate whether affected assets use vulnerable versions.
- Prepare remediation recommendation.

IMPORTANT:
Do not assume that all affected assets have been patched.
```

Replacement:

```text
TASK:
Rebook booking BK-10045.

FINDINGS:
- BL 482: Cancelled.
- Connection: BL 911 to Oslo at 18:30.
- Later flights: Retrieved.
- Alternative: BL 486 at 12:40, 4 seats left.

COMPLETED:
- Booking lookup.
- Flight search.

PENDING:
- Check that BL 486 lands in time for BL 911.
- Prepare rebooking recommendation.

IMPORTANT:
Do not assume the passenger has accepted the new flight.
```

**Code block: Common context compaction techniques (structured state)** (block `859c5123`)

Original:

```text
state = {
    "goal": "Investigate vulnerability",
    "completed_steps": [
        "CVE lookup",
        "Vendor advisory lookup"
    ],
    "findings": {
        "severity": "Critical",
        "patch_version": "4.2.1"
    },
    "pending_steps": [
        "Validate affected assets",
        "Generate report"
    ]
}
```

Replacement:

```text
state = {
    "goal": "Rebook cancelled passenger",
    "completed_steps": [
        "Booking lookup",
        "Flight search"
    ],
    "findings": {
        "flight_status": "Cancelled",
        "alternative": "BL 486 12:40"
    },
    "pending_steps": [
        "Check connecting flight BL 911",
        "Generate report"
    ]
}
```

**Visual** (`assets/js/viz/topics/agent-fundamentals.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: agent run, user box (fits: 'rebook a cancelled flight' would overflow) | `label: 'User request', sub: 'investigate a CVE'` | `label: 'User request', sub: 'rebook a flight'` |
| Visual: agent run, tools box | `label: 'Tool runtime', sub: 'vuln + asset APIs'` | `label: 'Tool runtime', sub: 'booking + flight APIs'` |
| Visual: agent run, step “Context engineering” | `The goal arrives: investigate a vulnerability, identify affected assets, find remediation options, prepare a report.` | `The goal arrives: investigate a cancelled flight, identify affected passengers, find rebooking options, prepare a report.` |
| Visual: agent run, step “Tool calling” | `validates it and calls the vulnerability or asset API.` | `validates it and calls the booking or flight API.` |
| Visual: scene summary “ReAct inside the agent loop” | `then break the advisory API and see which guard stops a runaway loop.` | `then break the flight-search API and see which guard stops a runaway loop.` |
| Visual: ReAct iteration limit | `Return what is known and say the patch status is unknown.` | `Return what is known and say the seat availability is unknown.` |
| Visual: dynamic plan state | `const [patch, setPatch] = useState(true);` | `const [seat, setSeat] = useState(true);` |
| Visual: dynamic plan rows | `const rows = planRows(type, done, running, patch);` | `const rows = planRows(type, done, running, seat);` |
| Visual: dynamic plan toggle | `<${Toggle} label="Vendor patch exists" hint="what step 2 will observe" checked=${patch} onChange=${(v) => { setPatch(v); reset(); }} />` | `<${Toggle} label="Later flight has seats" hint="what step 2 will observe" checked=${seat} onChange=${(v) => { setSeat(v); reset(); }} />` |
| Visual: compaction, the user message | `“Investigate CVE-2025-12345 … don’t assume assets are patched.”` | `“Rebook booking BK-10045 … don’t assume the passenger accepted the new flight.”` |

**Visual: ReAct scenarios** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
{ value: 'cve', label: 'CVE patch check', question: 'Find the latest information for CVE-2025-12345 and check whether a patch is available.' },
  { value: 'failing', label: 'Failing API', question: 'Same CVE request — but the vendor advisory API keeps timing out.' },
```

Replacement:

```js
{ value: 'flight', label: 'Flight and seats', question: 'Find the latest status of flight BL 482 and check whether a later flight has free seats.' },
  { value: 'failing', label: 'Failing API', question: 'Same flight request — but the flight-search API keeps timing out.' },
```

**Visual: ReAct traces (scenario key renamed with its check)** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
  if (kind === 'cve') {
    return [
      { k: 'T', text: 'I need vulnerability information.' },
      { k: 'A', text: 'search_vulnerability_db("CVE-2025-12345")' },
      { k: 'O', text: 'CVE details retrieved.' },
      { k: 'T', text: 'I need patch information.' },
      { k: 'A', text: 'search_vendor_advisory("CVE-2025-12345")' },
      { k: 'O', text: 'Patch version identified.' },
      { k: 'T', text: 'I have enough information.' },
      { k: 'F', text: 'Final response: CVE summary plus the patched version.' },
    ];
  }
  const out = [
    { k: 'T', text: 'I need vulnerability information.' },
    { k: 'A', text: 'search_vulnerability_db("CVE-2025-12345")' },
    { k: 'O', text: 'CVE details retrieved.' },
  ];
```

Replacement:

```js
  if (kind === 'flight') {
    return [
      { k: 'T', text: 'I need the flight’s status.' },
      { k: 'A', text: 'get_flight_status("BL 482")' },
      { k: 'O', text: 'BL 482 is cancelled.' },
      { k: 'T', text: 'I need a later flight with free seats.' },
      { k: 'A', text: 'search_flights(origin="Lisbon", destination="Amsterdam", after="10:15")' },
      { k: 'O', text: 'BL 486 at 12:40 has 4 free seats.' },
      { k: 'T', text: 'I have enough information.' },
      { k: 'F', text: 'Final response: BL 482 is cancelled; BL 486 at 12:40 has 4 free seats.' },
    ];
  }
  const out = [
    { k: 'T', text: 'I need the flight’s status.' },
    { k: 'A', text: 'get_flight_status("BL 482")' },
    { k: 'O', text: 'BL 482 is cancelled.' },
  ];
```

**Visual: ReAct failing call** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
out.push({ k: 'T', text: fails ? 'That call failed. Try the advisory again.' : 'I need patch information.' });
    out.push({ k: 'A', text: 'search_vendor_advisory("CVE-2025-12345")' });
```

Replacement:

```js
out.push({ k: 'T', text: fails ? 'That call failed. Try the flight search again.' : 'I need a later flight with free seats.' });
    out.push({ k: 'A', text: 'search_flights(origin="Lisbon", destination="Amsterdam", after="10:15")' });
```

**Visual: dynamic plan (variable renamed with every use)** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
const PLAN_GOAL = { fixed: 'Generate a customer order report', dynamic: 'Investigate a vulnerability', hier: 'Build a RAG application' };

function planRows(type, done, running, patch) {
  const st = (i) => (i < done ? 'done' : i === done && running ? 'running' : 'pending');
  if (type === 'fixed') return FIXED_TASKS.map((t, i) => ({ key: t, depth: 0, task: t, status: st(i) }));
  if (type === 'dynamic') {
    const rows = [
      { key: 'a', depth: 0, task: 'Search vulnerability', status: st(0) },
      { key: 'b', depth: 0, task: 'Check patch availability', status: st(1) },
    ];
    if (done < 2) rows.push({ key: 'c', depth: 1, task: 'If a patch exists → retrieve patch instructions, else → search for mitigation alternatives', status: 'waiting' });
    else {
      rows.push({ key: 'yes', depth: 1, task: 'Patch found → retrieve patch instructions', status: patch ? st(2) : 'skipped' });
      rows.push({ key: 'no', depth: 1, task: 'No patch → search for mitigation alternatives', status: patch ? 'skipped' : st(2) });
```

Replacement:

```js
const PLAN_GOAL = { fixed: 'Generate a customer order report', dynamic: 'Rebook a cancelled flight', hier: 'Build a RAG application' };

function planRows(type, done, running, seat) {
  const st = (i) => (i < done ? 'done' : i === done && running ? 'running' : 'pending');
  if (type === 'fixed') return FIXED_TASKS.map((t, i) => ({ key: t, depth: 0, task: t, status: st(i) }));
  if (type === 'dynamic') {
    const rows = [
      { key: 'a', depth: 0, task: 'Check flight status', status: st(0) },
      { key: 'b', depth: 0, task: 'Search later flights', status: st(1) },
    ];
    if (done < 2) rows.push({ key: 'c', depth: 1, task: 'If a seat exists → hold the seat, else → search for alternative routes', status: 'waiting' });
    else {
      rows.push({ key: 'yes', depth: 1, task: 'Seat found → hold the seat', status: seat ? st(2) : 'skipped' });
      rows.push({ key: 'no', depth: 1, task: 'No seat → search for alternative routes', status: seat ? 'skipped' : st(2) });
```

**Visual: compaction, iterations and the five facts (ids renamed with every use)** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
const ITER_WHAT = ['', 'vulnerability information', 'affected products', 'CVSS score', 'vendor advisory', 'patch version'];
const iterLabel = (i) => `Retrieved ${ITER_WHAT[i] || 'additional metadata'}`;
const CW_FACTS = [
  { id: 'objective', label: 'Objective: investigate CVE-2025-12345', src: 'user' },
  { id: 'constraint', label: 'Constraint: don’t assume assets are patched', src: 'user' },
  { id: 'products', label: 'Affected products: A and B', src: 2 },
  { id: 'severity', label: 'Severity: Critical', src: 3 },
  { id: 'advisory', label: 'Vendor advisory: retrieved', src: 4 },
  { id: 'patch', label: 'Patch: version 4.2.1', src: 5 },
```

Replacement:

```js
const ITER_WHAT = ['', 'booking details', 'connecting flight', 'flight status', 'later flights', 'seat availability'];
const iterLabel = (i) => `Retrieved ${ITER_WHAT[i] || 'additional metadata'}`;
const CW_FACTS = [
  { id: 'objective', label: 'Objective: rebook booking BK-10045', src: 'user' },
  { id: 'constraint', label: 'Constraint: don’t assume the passenger accepted the new flight', src: 'user' },
  { id: 'connection', label: 'Connection: BL 911 to Oslo at 18:30', src: 2 },
  { id: 'status', label: 'BL 482 status: cancelled', src: 3 },
  { id: 'later', label: 'Later flights: retrieved', src: 4 },
  { id: 'seat', label: 'Alternative: BL 486 at 12:40, 4 seats', src: 5 },
```

**Visual: compaction, the three summary techniques** (`assets/js/viz/topics/agent-fundamentals.js`)

Original:

```js
    if (has('severity')) findings.severity = 'Critical';
    if (has('products')) findings.affected = 'Product A, Product B';
    if (has('patch')) findings.patch_version = '4.2.1';
    return JSON.stringify({ goal: has('objective') ? 'Investigate CVE-2025-12345' : null, completed_steps: [done], findings, pending_steps: ['Validate affected assets', 'Generate report'] }, null, 2);
  }
  if (technique === 'external') {
    return [
      `Full tool outputs → PostgreSQL table "findings" (${done})`,
      'Notes → artifacts/cve-2025-12345.md',
      `In context: ${has('objective') ? 'goal, ' : ''}key findings, pending steps + these references`,
    ].join('\n');
  }
  const f = [has('severity') && 'Severity: Critical', has('products') && 'Affected products: A and B', has('advisory') && 'Vendor advisory: retrieved', has('patch') && 'Patch: 4.2.1'].filter(Boolean);
  return [
    has('objective') ? 'TASK: Investigate CVE-2025-12345.' : 'TASK: ??? (objective was lost)',
    `FINDINGS: ${f.length ? f.join('; ') : 'none yet'}`,
    `COMPLETED: ${done}`,
    'PENDING: validate affected assets; prepare remediation recommendation',
    has('constraint') && 'IMPORTANT: Do not assume all affected assets have been patched.',
```

Replacement:

```js
    if (has('status')) findings.flight_status = 'Cancelled';
    if (has('connection')) findings.connection = 'BL 911 18:30';
    if (has('seat')) findings.alternative = 'BL 486 12:40';
    return JSON.stringify({ goal: has('objective') ? 'Rebook booking BK-10045' : null, completed_steps: [done], findings, pending_steps: ['Check connecting flight BL 911', 'Generate report'] }, null, 2);
  }
  if (technique === 'external') {
    return [
      `Full tool outputs → PostgreSQL table "findings" (${done})`,
      'Notes → artifacts/bk-10045.md',
      `In context: ${has('objective') ? 'goal, ' : ''}key findings, pending steps + these references`,
    ].join('\n');
  }
  const f = [has('status') && 'BL 482: cancelled', has('connection') && 'Connection: BL 911 at 18:30', has('later') && 'Later flights: retrieved', has('seat') && 'Alternative: BL 486 at 12:40'].filter(Boolean);
  return [
    has('objective') ? 'TASK: Rebook booking BK-10045.' : 'TASK: ??? (objective was lost)',
    `FINDINGS: ${f.length ? f.join('; ') : 'none yet'}`,
    `COMPLETED: ${done}`,
    'PENDING: check that BL 486 lands in time for BL 911; prepare rebooking recommendation',
    has('constraint') && 'IMPORTANT: Do not assume the passenger has accepted the new flight.',
```

## B5. #8 Advanced agent architectures: the visual, with diagram labels that fit

### `advanced-agent-architectures`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| Guide: three common HITL patterns (3. Human input), matching the visual (constant 245) | `"Which maintenance window should I use for this server?"` | `"Should the refund go back to the card or be given as store credit?"` |
| Guide: three common HITL patterns (2. Review and editing), matching the visual (constant 241) | `The agent generates a remediation recommendation, and a human can modify it before execution.` | `The agent generates a refund recommendation, and a human can modify it before execution.` |

**Visual** (`assets/js/viz/topics/advanced-agent-architectures.js`)

| Where | Original | Replacement |
|---|---|---|
| Architecture: source box | `label: 'Security platform', sub: 'CVE findings', lg: 'START', icon: 'radar'` | `label: 'Help centre', sub: 'new claims', lg: 'START', icon: 'inbox'` |
| Architecture: research box (fits: 'order and delivery details' would overflow) | `label: 'Research agent', sub: 'CVE details'` | `label: 'Research agent', sub: 'order details'` |
| Architecture: risk box | `label: 'Risk agent', sub: 'severity & impact'` | `label: 'Risk agent', sub: 'eligibility & fraud'` |
| Architecture: fourth worker (id renamed with its edges and steps) | `{ id: 'asset', x: 515, y: 270, w: 170, label: 'Asset agent', sub: 'affected servers', lg: 'node', icon: 'server', tone: 'info' }` | `{ id: 'customer', x: 515, y: 270, w: 170, label: 'Customer agent', sub: 'order history', lg: 'node', icon: 'user', tone: 'info' }` |
| Architecture: resolution box | `label: 'Remediation', sub: 'fix plan', lg: 'node', icon: 'wrench'` | `label: 'Resolution', sub: 'refund plan', lg: 'node', icon: 'wallet'` |
| Architecture: execute box | `label: 'Execute fix', sub: 'idempotent'` | `label: 'Issue refund', sub: 'idempotent'` |
| Architecture: verify box | `label: 'Verify fix', sub: 're-scan'` | `label: 'Verify refund', sub: 'check payment'` |
| Architecture: edges | `{ from: 'orch', to: 'asset' }` | `{ from: 'orch', to: 'customer' }` |
| Architecture: edges | `{ from: 'asset', to: 'agg' }` | `{ from: 'customer', to: 'agg' }` |
| Architecture: step “A claim arrives” | `{ title: 'A finding arrives', nodes: ['source', 'orch'], edges: ['source>orch'], body: 'The security platform sends CVE findings.` | `{ title: 'A claim arrives', nodes: ['source', 'orch'], edges: ['source>orch'], body: 'The help centre sends new claims.` |
| Architecture: step “fan out” | `nodes: ['orch', 'research', 'risk', 'asset'], edges: ['orch>research', 'orch>risk', 'orch>asset']` | `nodes: ['orch', 'research', 'risk', 'customer'], edges: ['orch>research', 'orch>risk', 'orch>customer']` |
| Architecture: step “fan in” | `nodes: ['research', 'risk', 'asset', 'agg'], edges: ['research>agg', 'risk>agg', 'asset>agg']` | `nodes: ['research', 'risk', 'customer', 'agg'], edges: ['research>agg', 'risk>agg', 'customer>agg']` |
| Architecture: step “State and checkpoints” | `Shared state (CVE details, risk score, remediation status)` | `Shared state (order details, risk score, resolution status)` |
| Architecture: step “Resolution, then policy check” | `{ title: 'Remediation, then safety validation', nodes: ['agg', 'remed', 'safety'], edges: ['agg>remed', 'remed>safety'], body: 'The remediation agent proposes a fix; a safety check validates it against policy before anything touches production.' }` | `{ title: 'Resolution, then policy check', nodes: ['agg', 'remed', 'safety'], edges: ['agg>remed', 'remed>safety'], body: 'The resolution agent proposes a refund; a safety check validates it against policy before any money is paid.' }` |
| Architecture: step “Approved” | `body: 'The fix runs with retries and an idempotency key so a retry cannot apply it twice, then a re-scan verifies it worked.'` | `body: 'The refund runs with retries and an idempotency key so a retry cannot pay it twice, then a payment check verifies it worked.'` |
| Architecture: subtitle | `Analyse a CVE, prioritise risk and remediate it — with a person approving the production change.` | `Review a claim, check eligibility and fraud risk, and resolve it — with a person approving large refunds.` |
| Handoff: risk box (fits: 'eligibility & fraud risk' would overflow) | `label: 'Risk assessment', sub: 'severity & impact'` | `label: 'Risk assessment', sub: 'eligibility & fraud'` |
| Handoff: resolution box | `label: 'Remediation', sub: 'suggests a fix'` | `label: 'Resolution', sub: 'suggests a refund'` |
| Handoff: tool pill | `label: 'fetch_cve()', sub: 'CVE API tool'` | `label: 'get_order()', sub: 'orders API'` |
| Handoff: agent names | `remed: 'Remediation agent' }` | `remed: 'Resolution agent' }` |
| Handoff: tool-call step (matches the get_order() pill; missed by earlier scans) | `title: 'Research calls fetch_cve() — a tool call'` | `title: 'Research calls get_order() — a tool call'` |
| Handoff: request | `body: '“Analyze CVE-2026-12345 and recommend how to fix it.”'` | `body: '“Review claim CLM-2026-12345 and recommend how to resolve it.”'` |
| Handoff: research step | `title: 'Research gathers vulnerability details', body: 'Findings are written to shared state so the next agent can use them.', edges: [], patch: { research_result: { description: 'Remote code execution vulnerability', affected_version: '1.2.0' } } }` | `title: 'Research gathers order details', body: 'Findings are written to shared state so the next agent can use them.', edges: [], patch: { research_result: { description: 'Blender arrived broken', order_total: 49.99 } } }` |
| Handoff: risk handoff | `body: 'The receiving agent becomes responsible for evaluating severity and impact.'` | `body: 'The receiving agent becomes responsible for checking eligibility and fraud risk.'` |
| Handoff: risk step (0.08 = low fraud risk; nothing compares the score) | `title: 'Risk Assessment scores the finding', body: 'Severity and business impact are evaluated.', edges: [], patch: { risk_score: 9.8 } }` | `title: 'Risk Assessment scores the claim', body: 'Eligibility and fraud risk are evaluated.', edges: [], patch: { risk_score: 0.08 } }` |
| Handoff: resolution handoff | `title: 'Handoff → Remediation agent'` | `title: 'Handoff → Resolution agent'` |
| Handoff: resolution step | `title: 'Remediation suggests a fix', body: 'The specialist proposes the remediation.', edges: [], patch: { remediation: 'Upgrade to version 1.2.1' } }` | `title: 'Resolution suggests a refund', body: 'The specialist proposes the resolution.', edges: [], patch: { resolution: 'Refund €49.99' } }` |
| Handoff: shared state | `Object.assign({ cve_id: 'CVE-2026-12345', research_result: null, risk_score: null, remediation: null }` | `Object.assign({ claim_id: 'CLM-2026-12345', research_result: null, risk_score: null, resolution: null }` |
| Workers: bar labels | `` label: narrow ? (workers <= 3 ? range : '') : `vulns ${range}`, title: `Worker ${k + 1}: vulnerabilities ${range}` `` | `` label: narrow ? (workers <= 3 ? range : '') : `claims ${range}`, title: `Worker ${k + 1}: claims ${range}` `` |
| Workers: single-agent bar | `label: narrow ? '1–100' : 'vulns 1–100, one after another', title: 'A single agent analysing all 100 findings sequentially'` | `label: narrow ? '1–100' : 'claims 1–100, one after another', title: 'A single agent reviewing all 100 claims sequentially'` |
| Workers: slider hint | `hint="the guide uses 4 workers × 25 findings"` | `hint="the guide uses 4 workers × 25 claims"` |
| Workers: panel title | `Analyse 100 vulnerabilities — wall-clock time` | `Review 100 claims — wall-clock time` |
| Workers: note | `Illustrative timings: 6 s per finding,` | `Illustrative timings: 6 s per claim,` |
| Checkpoints: initial state | `const WF_INIT = { task_id: 'TASK-101', cve_id: null, research_result: null, risk_score: null, remediation: null, final_report: null };` | `const WF_INIT = { task_id: 'TASK-101', claim_id: null, research_result: null, risk_score: null, resolution: null, final_report: null };` |
| Checkpoints: failure note | `note: '“Generate remediation” failed — for example, the LLM API timed out.'` | `note: '“Generate resolution” failed — for example, the LLM API timed out.'` |
| Approval: “Human input” preset | `question: 'Which maintenance window should I use for this server?'` | `question: 'Should the refund go back to the card or be given as store credit?'` |
| Approval: steps before the pause | `const HITL_PRE = ['AI agent identifies the vulnerability', 'Risk Assessment agent determines severity', 'Remediation agent generates a plan'];` | `const HITL_PRE = ['AI agent reviews the claim', 'Risk Assessment agent checks eligibility and fraud risk', 'Resolution agent proposes a refund'];` |
| Approval: editable plan | `const [plan, setPlan] = useState('Upgrade PROD-101 to version 1.2.1');` | `const [plan, setPlan] = useState('Refund €780 for claim CLM-2026-12398');` |
| Approval: reset | `setPlan('Upgrade PROD-101 to version 1.2.1');` | `setPlan('Refund €780 for claim CLM-2026-12398');` |
| Approval: code preview | `const ticketCall = idem ? 'create_change_ticket(\n        idempotency_key="CVE-2026-12345-PROD-101")' : 'create_change_ticket()';` | `const ticketCall = idem ? 'issue_refund(\n        idempotency_key="CLM-2026-12398-REFUND-1")' : 'issue_refund()';` |
| Approval: code preview | `'state["remediation"]'` | `'state["resolution"]'` |
| Approval: last step | `'Execute the remediation'` | `'Issue the refund'` |
| Approval: question | `'Do you approve upgrading production server PROD-101?'` | `'Do you approve a €780 refund for claim CLM-2026-12398?'` |
| Approval: plan field label | `<label class="sr-only" for="hitl-plan">Remediation plan</label>` | `<label class="sr-only" for="hitl-plan">Refund plan</label>` |
| Stop conditions: examples | `ex: 'Vulnerability report completed'` | `ex: 'Claim decision completed'` |
| Stop conditions: examples | `ex: 'CVE API unavailable'` | `ex: 'Orders API unavailable'` |
| Stop conditions: examples (matches the guide's “Unauthorized refund.”) | `ex: 'Unauthorized production modification'` | `ex: 'Unauthorized refund'` |
| Stop conditions: presets | `text: 'Next action would modify production without authorization.'` | `text: 'Next action would issue a refund without authorization.'` |
| Stop conditions: log | `` `Searched vulnerability database ${String.fromCharCode(64 + i)} — information still incomplete.` `` | `` `Searched order database ${String.fromCharCode(64 + i)} — information still incomplete.` `` |
| Failures: timeout example | `ex: 'The CVE API takes too long.'` | `ex: 'The orders API takes too long.'` |
| Failures: fallback | `the secondary CVE API answered instead.` | `the backup orders API answered instead.` |
| Failures: fallback toggle (matches the guide's backup_orders_api(); missed by earlier scans) | `hint="secondary_cve_api()"` | `hint="backup_orders_api()"` |

**Visual: Checkpoints: workflow steps (step id renamed; nothing else refers to it)** (`assets/js/viz/topics/advanced-agent-architectures.js`)

Original:

```js
{ id: 'fetch', label: 'Fetch vulnerability data', patch: { cve_id: 'CVE-2026-12345' } },
  { id: 'research', label: 'Research vulnerability', patch: { research_result: { description: 'Remote code execution vulnerability', affected_version: '1.2.0' } } },
  { id: 'risk', label: 'Calculate risk score', patch: { risk_score: 9.8 } },
  { id: 'remediation', label: 'Generate remediation', patch: { remediation: 'Upgrade to version 1.2.1' } },
```

Replacement:

```js
{ id: 'fetch', label: 'Fetch claim data', patch: { claim_id: 'CLM-2026-12345' } },
  { id: 'research', label: 'Research claim', patch: { research_result: { description: 'Blender arrived broken', order_total: 49.99 } } },
  { id: 'risk', label: 'Calculate risk score', patch: { risk_score: 0.08 } },
  { id: 'resolution', label: 'Generate resolution', patch: { resolution: 'Refund €49.99' } },
```

**Visual: Approval: payloads** (`assets/js/viz/topics/advanced-agent-architectures.js`)

Original:

```js
{ value: 'approval', label: 'Approval', payload: { question: 'Approve production remediation?', recommendation: 'Upgrade to version 1.2.1' } },
  { value: 'edit', label: 'Review & edit', payload: { question: 'Review and edit the remediation before it runs.', recommendation: 'Upgrade to version 1.2.1' } },
```

Replacement:

```js
{ value: 'approval', label: 'Approval', payload: { question: 'Approve refund over €500?', recommendation: 'Refund €780 for claim CLM-2026-12398' } },
  { value: 'edit', label: 'Review & edit', payload: { question: 'Review and edit the refund before it runs.', recommendation: 'Refund €780 for claim CLM-2026-12398' } },
```

**Visual: Stop conditions: presets** (`assets/js/viz/topics/advanced-agent-architectures.js`)

Original:

```js
{ value: 'done', label: 'Report completes', event: { at: 5, id: 'done', text: 'Enough information — vulnerability report completed.' } },
  { value: 'tool', label: 'CVE API down', event: { at: 3, id: 'tool', text: 'CVE API unavailable — a critical dependency failed.' } },
```

Replacement:

```js
{ value: 'done', label: 'Decision completes', event: { at: 5, id: 'done', text: 'Enough information — claim decision completed.' } },
  { value: 'tool', label: 'Orders API down', event: { at: 3, id: 'tool', text: 'Orders API unavailable — a critical dependency failed.' } },
```

## B6. #9 MCP: the end-to-end flow (Loans MCP + Members MCP + Reminder agent), the A2A scene and the server code

### `mcp-and-agent-communication`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 7. Example heading (constant 819) | `Example: Enterprise Vulnerability Management AI Agent` | `Example: Library Operations AI Agent` |
| 7. Example: capabilities (constant 821) | `Retrieve vulnerability information.` | `Retrieve loan information.` |
| 7. Example: capabilities (constant 822) | `Analyze security findings.` | `Decide which members need a reminder.` |
| 7. Example: capabilities (constant 824) | `Update ServiceNow records.` | `Update member records.` |
| 7. Example: technologies (MCP) (constant 839) | `Connects to ServiceNow, GitHub, Jira` | `Connects to the loans and members systems` |
| 7. Example: technologies (A2A) (constant 842) | `Delegates security analysis` | `Delegates reminder decisions` |
| 7. Example: technologies (computer use) (constant 845) | `Navigates ServiceNow UI` | `Navigates the library website` |
| 7. Example execution (request) (constant 855) | `"Find critical vulnerabilities from AWS Inspector, analyze their risk, and update the corresponding ServiceNow records."` | `"Find loans overdue by more than 30 days, decide who needs a reminder, and update the corresponding member records."` |
| 7. Example execution (constant 858) | `The MCP client connects to the AWS Inspector MCP server.` | `The MCP client connects to the Loans MCP server.` |
| 7. Example execution (tool name) (constant 860) | `search_vulnerabilities` | `search_loans` |
| 7. Example execution (constant 862) | `The results are sent to a Security Analysis Agent using A2A.` | `The results are sent to a Reminder Agent using A2A.` |
| 7. Example execution (constant 863) | `The Security Agent analyzes the findings.` | `The Reminder Agent decides who needs a reminder.` |
| 7. Example execution (Members MCP looks up) (constant 864) | `It uses another MCP server to retrieve ServiceNow records.` | `It uses another MCP server, Members MCP, to retrieve the matching member records.` |
| 7. Example execution (constant 865) | `The agent recommends appropriate status updates.` | `The agent recommends a reminder for each member who needs one.` |
| 7. Example execution (Members MCP writes) (constant 868) | `The ServiceNow MCP server executes the update.` | `The Members MCP server executes the update.` |

**Code block: 2.3 Building a simple MCP server** (block `69ce8957`)

Original:

```text
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("ServiceNow Assistant")

@mcp.tool()
def get_vulnerability(vulnerability_id: str) -> dict:
    """
    Retrieve vulnerability details
    using a vulnerability ID.
    """

    return {
        "id": vulnerability_id,
        "severity": "Critical",
        "status": "Open",
        "source": "AWS Inspector"
    }


@mcp.tool()
def calculate_risk_score(
    severity: str,
    exposure: int
) -> float:
    """
    Calculate a simplified risk score.
    """

    severity_scores = {
        "Critical": 10,
        "High": 8,
        "Medium": 5,
        "Low": 2
    }

    return severity_scores.get(severity, 0) * exposure


if __name__ == "__main__":
    mcp.run()
```

Replacement:

```text
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Library Assistant")

@mcp.tool()
def get_book(book_id: str) -> dict:
    """
    Retrieve book details
    using a book ID.
    """

    return {
        "id": book_id,
        "title": "The Glass Orchard",
        "status": "On loan",
        "due": "2026-03-14"
    }


@mcp.tool()
def calculate_late_fee(
    membership: str,
    days_late: int
) -> float:
    """
    Calculate a simplified late fee.
    """

    daily_rates = {
        "Standard": 0.25,
        "Student": 0.10,
        "Senior": 0.10,
        "Staff": 0.0
    }

    return daily_rates.get(membership, 0) * days_late


if __name__ == "__main__":
    mcp.run()
```

**Visual** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: end-to-end scene, diagram label | `label="Enterprise vulnerability management agent using MCP, A2A and authorization"` | `label="Library operations agent using MCP, A2A and authorization"` |
| Visual: A2A step 1 | `fetches the Security Review Agent’s Agent Card.` | `fetches the Code Review Agent’s Agent Card.` |
| Visual: A2A step 2 | `here “code-security-review”` | `here “code-review”` |
| Visual: A2A step 3 and task message × 2 | `Please review this Python API for SQL injection vulnerabilities.` | `Please review this Python function for bugs and missing error handling.` |
| Visual: A2A step 5 | `body: 'The security report comes back as an artifact; the orchestrator builds the final response.', state: 'completed', show: 'artifact', flow: ['left', 'artifact: security report']` | `body: 'The review report comes back as an artifact; the orchestrator builds the final response.', state: 'completed', show: 'artifact', flow: ['left', 'artifact: review report']` |
| Visual: MCP or A2A quiz | `{ q: 'Ask a security agent to review code', a: 'A2A',` | `{ q: 'Ask a code-review agent to review a pull request', a: 'A2A',` |
| Visual: MCP or A2A quiz | `{ q: 'Search Jira tickets', a: 'MCP', why: 'Tool access through a Jira MCP server.' },` | `{ q: 'Search GitHub issues', a: 'MCP', why: 'Tool access through a GitHub MCP server.' },` |
| Visual: MCP or A2A quiz | `{ q: 'Read a ServiceNow schema', a: 'MCP',` | `{ q: 'Read the book schema', a: 'MCP',` |
| Visual: A2A flow box | `${box('Security agent', 'A2A server')}` | `${box('Code review agent', 'A2A server')}` |
| Visual: A2A artifact | `json({ type: 'security-report', findings: [{ issue: 'SQL injection', location: 'api/users.py', severity: 'High' }] })` | `json({ type: 'review-report', findings: [{ issue: 'Missing error handling', location: 'api/users.py', priority: 'High' }] })` |
| Visual: A2A callout | `Example: ask a security agent to review code.` | `Example: ask a code-review agent to review a pull request.` |
| Visual: A2A panel title | `Orchestrator → Security Review Agent (A2A)` | `Orchestrator → Code Review Agent (A2A)` |

**Visual: end-to-end scene, nodes, edges and steps (node ids renamed with every reference)** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

Original:

```js
const E2E_NODES = [
  { id: 'user', x: 90, y: 70, w: 150, label: 'User', sub: 'security analyst', icon: 'user', tone: 'muted' },
  { id: 'orch', x: 330, y: 70, w: 196, label: 'Orchestrator agent', sub: 'MCP host + LLM', icon: 'bot', tone: 'accent' },
  { id: 'sec', x: 790, y: 70, w: 196, label: 'Security agent', sub: 'A2A server', icon: 'shield', tone: 'violet' },
  { id: 'awsmcp', x: 170, y: 220, w: 190, label: 'Inspector MCP', sub: 'MCP server', icon: 'server', tone: 'info' },
  { id: 'auth', x: 475, y: 220, w: 160, label: 'Authorization', sub: 'OAuth · RBAC', icon: 'lock', tone: 'warn' },
  { id: 'snmcp', x: 790, y: 220, w: 180, label: 'ServiceNow MCP', sub: 'MCP server', icon: 'server', tone: 'info' },
  { id: 'awsapi', x: 170, y: 360, w: 160, label: 'AWS Inspector', sub: 'findings API', icon: 'cloud', tone: 'muted' },
  { id: 'human', x: 475, y: 360, w: 170, label: 'Human approval', sub: 'admin confirms', icon: 'user-check', tone: 'pink' },
  { id: 'sn', x: 790, y: 360, w: 180, label: 'ServiceNow', sub: 'vulnerable items', icon: 'database', tone: 'muted' },
];
const E2E_EDGES = [
  { from: 'user', to: 'orch', both: true },
  { from: 'orch', to: 'awsmcp', label: 'tools/call' },
  { from: 'awsmcp', to: 'awsapi', label: 'REST API' },
  { from: 'orch', to: 'sec', curve: -16, label: 'A2A task', labelDy: -8 },
  { from: 'sec', to: 'orch', curve: -16, label: 'artifact', labelDy: 8 },
  { from: 'sec', to: 'snmcp', label: 'MCP' },
  { from: 'snmcp', to: 'sn', label: 'REST API' },
  { from: 'orch', to: 'auth', label: 'authorize' },
  { from: 'auth', to: 'human', label: 'needs approval' },
  { from: 'human', to: 'snmcp', label: 'approved → tools/call' },
];
const E2E_STEPS = [
  { title: 'The orchestrator understands the request', nodes: ['user', 'orch'], edges: ['user>orch'], body: '“Find critical vulnerabilities from AWS Inspector, analyse their risk and update the matching ServiceNow records.” The orchestrator is the MCP host: it runs the LLM and its MCP clients.' },
  { title: 'An MCP client connects to the Inspector server', nodes: ['orch', 'awsmcp'], edges: ['orch>awsmcp'], body: 'One client per server: initialize, negotiate the protocol version and capabilities, then tools/list to discover what the server offers.' },
  { title: 'tools/call search_vulnerabilities', nodes: ['orch', 'awsmcp', 'awsapi'], edges: ['orch>awsmcp', 'awsmcp>awsapi'], body: 'The LLM picks the tool and its arguments; the client sends a JSON-RPC tools/call. The MCP server — an adapter — calls the real AWS Inspector API.' },
  { title: 'A2A: delegate the analysis', nodes: ['orch', 'sec'], edges: ['orch>sec'], body: 'The findings go to an independent Security Analysis Agent as an A2A task. MCP connects agents to tools; A2A connects agents to agents.' },
  { title: 'The security agent analyses — using its own MCP server', nodes: ['sec', 'snmcp', 'sn'], edges: ['sec>snmcp', 'snmcp>sn'], body: 'It retrieves the matching ServiceNow records through a separate MCP server. Servers don’t share each other’s credentials or context.' },
  { title: 'It returns recommendations as an artifact', nodes: ['sec', 'orch'], edges: ['sec>orch'], body: 'The A2A task completes and its artifact — recommended status updates — returns to the orchestrator.' },
  { title: 'Authorization check', nodes: ['orch', 'auth'], edges: ['orch>auth'], body: 'Can this user update these records? The token’s audience and scopes, plus RBAC/ABAC rules, are enforced outside the prompt.' },
  { title: 'Human approval for a consequential change', nodes: ['auth', 'human'], edges: ['auth>human'], body: 'Being allowed to update is not the same as approving this particular update, so the application asks first.' },
  { title: 'The ServiceNow MCP server executes the update', nodes: ['human', 'snmcp', 'sn'], edges: ['human>snmcp', 'snmcp>sn'], body: 'Only now does tools/call reach the server that writes to ServiceNow — validated server-side, with an audit trail.' },
  { title: 'Verify and report', nodes: ['orch', 'user'], edges: ['user>orch'], body: 'The system verifies the updates and reports back. LLM + LangGraph + MCP + A2A + computer use + OAuth/RBAC: each solves a different part.' },
];

```

Replacement:

```js
const E2E_NODES = [
  { id: 'user', x: 90, y: 70, w: 150, label: 'User', sub: 'librarian', icon: 'user', tone: 'muted' },
  { id: 'orch', x: 330, y: 70, w: 196, label: 'Orchestrator agent', sub: 'MCP host + LLM', icon: 'bot', tone: 'accent' },
  { id: 'remind', x: 790, y: 70, w: 196, label: 'Reminder agent', sub: 'A2A server', icon: 'bell', tone: 'violet' },
  { id: 'loansmcp', x: 170, y: 220, w: 190, label: 'Loans MCP', sub: 'MCP server', icon: 'server', tone: 'info' },
  { id: 'auth', x: 475, y: 220, w: 160, label: 'Authorization', sub: 'OAuth · RBAC', icon: 'lock', tone: 'warn' },
  { id: 'membersmcp', x: 790, y: 220, w: 180, label: 'Members MCP', sub: 'MCP server', icon: 'server', tone: 'info' },
  { id: 'loans', x: 170, y: 360, w: 160, label: 'Loans system', sub: 'loans API', icon: 'book-open', tone: 'muted' },
  { id: 'human', x: 475, y: 360, w: 170, label: 'Human approval', sub: 'admin confirms', icon: 'user-check', tone: 'pink' },
  { id: 'members', x: 790, y: 360, w: 180, label: 'Members system', sub: 'member records', icon: 'users', tone: 'muted' },
];
const E2E_EDGES = [
  { from: 'user', to: 'orch', both: true },
  { from: 'orch', to: 'loansmcp', label: 'tools/call' },
  { from: 'loansmcp', to: 'loans', label: 'REST API' },
  { from: 'orch', to: 'remind', curve: -16, label: 'A2A task', labelDy: -8 },
  { from: 'remind', to: 'orch', curve: -16, label: 'artifact', labelDy: 8 },
  { from: 'remind', to: 'membersmcp', label: 'MCP' },
  { from: 'membersmcp', to: 'members', label: 'REST API' },
  { from: 'orch', to: 'auth', label: 'authorize' },
  { from: 'auth', to: 'human', label: 'needs approval' },
  { from: 'human', to: 'membersmcp', label: 'approved → tools/call' },
];
const E2E_STEPS = [
  { title: 'The orchestrator understands the request', nodes: ['user', 'orch'], edges: ['user>orch'], body: '“Find loans overdue by more than 30 days, decide who needs a reminder and update the matching member records.” The orchestrator is the MCP host: it runs the LLM and its MCP clients.' },
  { title: 'An MCP client connects to the Loans server', nodes: ['orch', 'loansmcp'], edges: ['orch>loansmcp'], body: 'One client per server: initialize, negotiate the protocol version and capabilities, then tools/list to discover what the server offers.' },
  { title: 'tools/call search_loans', nodes: ['orch', 'loansmcp', 'loans'], edges: ['orch>loansmcp', 'loansmcp>loans'], body: 'The LLM picks the tool and its arguments; the client sends a JSON-RPC tools/call. The MCP server — an adapter — calls the library’s real loans API.' },
  { title: 'A2A: delegate the decision', nodes: ['orch', 'remind'], edges: ['orch>remind'], body: 'The overdue loans go to an independent Reminder Agent as an A2A task. MCP connects agents to tools; A2A connects agents to agents.' },
  { title: 'The reminder agent decides — using its own MCP server', nodes: ['remind', 'membersmcp', 'members'], edges: ['remind>membersmcp', 'membersmcp>members'], body: 'It retrieves the matching member records through a separate MCP server. Servers don’t share each other’s credentials or context.' },
  { title: 'It returns recommendations as an artifact', nodes: ['remind', 'orch'], edges: ['remind>orch'], body: 'The A2A task completes and its artifact — recommended reminders — returns to the orchestrator.' },
  { title: 'Authorization check', nodes: ['orch', 'auth'], edges: ['orch>auth'], body: 'Can this user update these records? The token’s audience and scopes, plus RBAC/ABAC rules, are enforced outside the prompt.' },
  { title: 'Human approval for a consequential change', nodes: ['auth', 'human'], edges: ['auth>human'], body: 'Being allowed to update is not the same as approving this particular update, so the application asks first.' },
  { title: 'The Members MCP server executes the update', nodes: ['human', 'membersmcp', 'members'], edges: ['human>membersmcp', 'membersmcp>members'], body: 'Only now does tools/call reach the server that writes to the members system — validated server-side, with an audit trail.' },
  { title: 'Verify and report', nodes: ['orch', 'user'], edges: ['user>orch'], body: 'The system verifies the updates and reports back. LLM + LangGraph + MCP + A2A + computer use + OAuth/RBAC: each solves a different part.' },
];

```

**Visual: A2A agent card** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

Original:

```js
  name: 'Security Review Agent',
  description: 'Reviews code for security issues',
  url: 'https://security-agent.example.com',
  version: '1.0.0',
  skills: [{ id: 'code-security-review', name: 'Code Security Review', description: 'Finds vulnerabilities in source code' }],
```

Replacement:

```js
  name: 'Code Review Agent',
  description: 'Reviews code for bugs',
  url: 'https://review-agent.example.com',
  version: '1.0.0',
  skills: [{ id: 'code-review', name: 'Code Review', description: 'Reviews pull requests for bugs and missing error handling' }],
```

## B7. #11 LLM systems at scale: async example, tenant, fine-tuning (three fields) and RAG + fine-tuning

### `distributed-processing`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 5.2 Why is async important? (constant 414) | `Find the security vulnerabilities affecting our cloud infrastructure.` | `Find the customer complaints about late deliveries this month.` |
| 6.1 Real-life example (tenants) (constant 486) | `Company A – Northwind Labs.` | `Company A – Bluebird Co.` |
| 7.2 What is fine-tuning? (constant 614) | `You want an LLM to classify ServiceNow vulnerability records into a standardized format.` | `You want an LLM to classify customer support emails into a standardized format.` |
| 7.4 When should you use RAG? (constant 666) | `Security vulnerability intelligence.` | `Product catalogs with prices that change daily.` |
| 7.5 When should you use fine-tuning? (constant 676) | `ServiceNow vulnerability categorization.` | `Support ticket categorization.` |
| 7.6 Can we combine RAG and fine-tuning? (constant 683) | `For example, imagine you build a ServiceNow AI Vulnerability Assistant.` | `For example, imagine you build an AI customer-support assistant for an online store.` |
| 7.6 Can we combine RAG and fine-tuning? (constant 685) | `Understand ServiceNow vulnerability terminology.` | `Understand the store's product and order terminology.` |
| 7.6 Can we combine RAG and fine-tuning? (constant 687) | `Retrieve the latest vulnerability information.` | `Retrieve the latest return and delivery policies.` |
| 7.6 Can we combine RAG and fine-tuning? (constant 688) | `Generate accurate remediation recommendations.` | `Generate accurate resolution recommendations.` |
| 7.6 Hybrid architecture (question) (constant 692) | `"How should I remediate this CVE?"` | `"How should I resolve this return request?"` |
| 7.6 Hybrid architecture (RAG) (constant 694) | `Retrieves current CVE details, internal policies and remediation documents.` | `Retrieves current order details, internal policies and return documents.` |
| 7.6 Hybrid architecture (fine-tuned model) (constant 696) | `Understands specialized vulnerability terminology and output conventions.` | `Understands specialized support terminology and output conventions.` |
| 7.6 Hybrid architecture (output) (constant 699) | `Structured remediation recommendation` | `Structured resolution recommendation` |
| 8. How all seven topics work together (constant 733) | `Perform vulnerability analysis.` | `Perform document analysis.` |

**Code block: 7.2 What is fine-tuning? (training example: three output fields, as before)** (block `9eaffadf`)

Original:

```text
{
  "input": "Critical vulnerability found on server",
  "output": {
    "severity": "Critical",
    "category": "Infrastructure",
    "priority": "P1"
  }
}
```

Replacement:

```text
{
  "input": "My package arrived damaged",
  "output": {
    "issue": "Damaged item",
    "category": "Delivery",
    "priority": "P2"
  }
}
```

**Visual** (`assets/js/viz/topics/distributed-processing.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: tenants | `{ id: 'A', key: 'tenant_A', name: 'Northwind Labs',` | `{ id: 'A', key: 'tenant_A', name: 'Bluebird Co.',` |
| Visual: Company A's third document (same relevance scores) | `{ id: 'a3', tenant: 'A', title: 'Security runbook' },` | `{ id: 'a3', tenant: 'A', title: 'IT security policy' },` |
| Visual: the query that finds it (“incidents” was the old scenario's word; the key is used nowhere else) | `{ value: 'security', label: 'How do we handle security incidents?'` | `{ value: 'laptop', label: 'What do I do if my laptop is stolen?'` |
| Visual: RAG or fine-tuning presets | `{ label: 'ServiceNow vulnerability categorization', needs: ['classify', 'json'] },` | `{ label: 'Support ticket categorization', needs: ['classify', 'json'] },` |
| Visual: RAG or fine-tuning presets | `{ label: 'ServiceNow AI Vulnerability Assistant', needs: ['latest', 'changing', 'classify', 'style'] },` | `{ label: 'Store support assistant', needs: ['latest', 'changing', 'classify', 'style'] },` |

## B8. #12 Reliability: the trace with all four spans, and the production-architecture scene

### `reliability-and-observability`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 4.5 Distributed tracing (request) (constant 418) | `"Find all critical vulnerabilities in my AWS environment and create incidents for them."` | `"Re-order my usual Friday lunch and tell me when it arrives."` |
| 4.5 Distributed tracing (table, 2,000 ms) (constant 429) | `AWS search` | `Restaurant status check` |
| 4.5 Distributed tracing (table, 6,000 ms) (constant 431) | `Vulnerability analysis` | `Order history analysis` |
| 4.5 Distributed tracing (table, 3,000 ms) (constant 433) | `Risk classification` | `Menu matching` |
| 4.5 Distributed tracing (table, 3,000 ms) (constant 435) | `Incident creation` | `Order placement` |
| 7. How all six concepts work together (constant 781) | `Imagine you're developing an enterprise AI assistant that can investigate vulnerabilities, query internal knowledge, and create ServiceNow incidents.` | `Imagine you're developing an AI assistant for QuickBite that can answer menu questions, check order history, and place orders.` |
| 7. Architecture: 1. User request (constant 783) | `Investigate critical vulnerabilities` | `Re-order my usual Friday lunch` |
| 7. Architecture: 5. Agent execution (constant 794) | `Risk analysis` | `Order history analysis` |
| 7. Architecture: 5. Agent execution (constant 795) | `Incident Agent` | `Order Agent` |
| 7. Architecture: 5. Agent execution (constant 796) | `ServiceNow tools` | `QuickBite tools` |
| 7. Architecture: 6. Idempotent tool execution (constant 800) | `Prevent duplicate incident creation` | `Prevent duplicate orders` |

**Code block: 4.5 Distributed tracing (spans)** (block `92b7a515`)

Original:

```text
User Request
    |
    v
Orchestrator Agent
    |
    +----> AWS Search Tool
    |
    +----> Vulnerability Analysis Agent
    |
    +----> Risk Classification Agent
    |
    +----> Incident Creation Tool
    |
    v
Final Response
```

Replacement:

```text
User Request
    |
    v
Orchestrator Agent
    |
    +----> Restaurant Status Tool
    |
    +----> Order History Agent
    |
    +----> Menu Matching Agent
    |
    +----> Order Placement Tool
    |
    v
Final Response
```

**Visual** (`assets/js/viz/topics/reliability-and-observability.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: trace, selected span | `const [sel, setSel] = useState('vuln');` | `const [sel, setSel] = useState('history');` |
| Visual: trace, failure toggle | `hint="risk classification’s LLM call times out once" checked=${fail} onChange=${(v) => { setFail(v); if (!v && sel.startsWith('risk-')) setSel('risk'); }} />` | `hint="menu matching’s LLM call times out once" checked=${fail} onChange=${(v) => { setFail(v); if (!v && sel.startsWith('menu-')) setSel('menu'); }} />` |
| Visual: trace, request | `“Find all critical vulnerabilities in my AWS environment and create incidents for them.”` | `“Re-order my usual Friday lunch and tell me when it arrives.”` |
| Visual: architecture, user box | `label: 'User request', sub: 'investigate vulns'` | `label: 'User request', sub: 'reorder Friday lunch'` |
| Visual: architecture, analysis box | `label: 'Analysis agent', sub: 'risk analysis'` | `label: 'Analysis agent', sub: 'order history'` |
| Visual: architecture, tool agent box | `{ id: 'incident', x: 930, y: 244, w: 170, label: 'Incident agent', sub: 'ServiceNow tools',` | `{ id: 'order', x: 930, y: 244, w: 170, label: 'Order agent', sub: 'QuickBite tools',` |
| Visual: architecture, stages | `'research', 'analysis', 'incident', 'summary', 'tool', 'store', 'done'];` | `'research', 'analysis', 'order', 'summary', 'tool', 'store', 'done'];` |
| Visual: architecture, step 1 | `body: '“Investigate critical vulnerabilities.” The API gateway` | `body: '“Re-order my usual Friday lunch.” The API gateway` |
| Visual: architecture, step “Agents do the work” | `and the analysis agent assesses risk.` | `and the analysis agent checks the order history.` |
| Visual: architecture, step “Side effects” | `nodes: ['analysis', 'incident', 'tool'], edges: ['analysis>incident', 'incident>tool'], body: 'Creating a ServiceNow incident changes the outside world. With an idempotency key, a retried call returns the existing incident instead of creating a duplicate.'` | `nodes: ['analysis', 'order', 'tool'], edges: ['analysis>order', 'order>tool'], body: 'Placing a QuickBite order changes the outside world and charges a card. With an idempotency key, a retried call returns the existing order instead of placing a duplicate.'` |
| Visual: architecture, step “Summarize” | `nodes: ['incident', 'summary', 'store'], edges: ['incident>summary', 'summary>store']` | `nodes: ['order', 'summary', 'store'], edges: ['order>summary', 'summary>store']` |

**Visual: trace spans** (`assets/js/viz/topics/reliability-and-observability.js`)

Original:

```js
    { id: 'aws', name: 'AWS search tool', depth: 1, start: 500, dur: 2000, kind: 'tool', attrs: { tool: 'aws_search', assets_scanned: 412 } },
    { id: 'vuln', name: 'Vulnerability analysis', depth: 1, start: 2500, dur: 6000, kind: 'llm', attrs: { model: MODEL, input_tokens: 9800, output_tokens: 1400 } },
  ];
  let t = 8500;
  if (fail) {
    spans.push({ id: 'risk', name: 'Risk classification', depth: 1, start: t, dur: 8000, kind: 'llm', attrs: { model: MODEL, retries: 1, status: 'ok after retry' } });
    spans.push({ id: 'risk-1', name: 'LLM call · attempt 1', depth: 2, start: t, dur: 5000, kind: 'error', attrs: { error: 'timeout', status: 'error' } });
    spans.push({ id: 'risk-w', name: 'retry backoff', depth: 2, start: t + 5000, dur: 1000, kind: 'wait', attrs: { backoff_ms: 1000 } });
    spans.push({ id: 'risk-2', name: 'LLM call · attempt 2', depth: 2, start: t + 6000, dur: 2000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 8000;
  } else {
    spans.push({ id: 'risk', name: 'Risk classification', depth: 1, start: t, dur: 3000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 3000;
  }
  spans.push({ id: 'inc', name: 'Incident creation tool', depth: 1, start: t, dur: 3000, kind: 'tool', attrs: { tool: 'servicenow.create_incident', idempotency_key: 'req-123' } });
```

Replacement:

```js
    { id: 'status', name: 'Restaurant status tool', depth: 1, start: 500, dur: 2000, kind: 'tool', attrs: { tool: 'restaurant_status', restaurant: 'Pasta Place' } },
    { id: 'history', name: 'Order history analysis', depth: 1, start: 2500, dur: 6000, kind: 'llm', attrs: { model: MODEL, input_tokens: 9800, output_tokens: 1400 } },
  ];
  let t = 8500;
  if (fail) {
    spans.push({ id: 'menu', name: 'Menu matching', depth: 1, start: t, dur: 8000, kind: 'llm', attrs: { model: MODEL, retries: 1, status: 'ok after retry' } });
    spans.push({ id: 'menu-1', name: 'LLM call · attempt 1', depth: 2, start: t, dur: 5000, kind: 'error', attrs: { error: 'timeout', status: 'error' } });
    spans.push({ id: 'menu-w', name: 'retry backoff', depth: 2, start: t + 5000, dur: 1000, kind: 'wait', attrs: { backoff_ms: 1000 } });
    spans.push({ id: 'menu-2', name: 'LLM call · attempt 2', depth: 2, start: t + 6000, dur: 2000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 8000;
  } else {
    spans.push({ id: 'menu', name: 'Menu matching', depth: 1, start: t, dur: 3000, kind: 'llm', attrs: { model: MODEL, input_tokens: 2100, output_tokens: 300 } });
    t += 3000;
  }
  spans.push({ id: 'order', name: 'Order placement tool', depth: 1, start: t, dur: 3000, kind: 'tool', attrs: { tool: 'quickbite.place_order', idempotency_key: 'req-123' } });
```

**Visual: trace logs** (`assets/js/viz/topics/reliability-and-observability.js`)

Original:

```js
if (s.id === 'risk' && fail) {
      lines.push({ t: s.start, level: 'INFO', text: 'LLM request started (risk classification)' });
```

Replacement:

```js
if (s.id === 'menu' && fail) {
      lines.push({ t: s.start, level: 'INFO', text: 'LLM request started (menu matching)' });
```

**Visual: architecture, edges** (`assets/js/viz/topics/reliability-and-observability.js`)

Original:

```js
{ from: 'analysis', to: 'incident' },
  { from: 'incident', to: 'tool' },
  { from: 'incident', to: 'summary' },
```

Replacement:

```js
{ from: 'analysis', to: 'order' },
  { from: 'order', to: 'tool' },
  { from: 'order', to: 'summary' },
```

## B9. #1 LLM Fundamentals: the §9 example

### `llm-fundamentals`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 9. How these concepts connect (constant 732) | `Imagine you're building an AI assistant that answers questions about ServiceNow technical documentation.` | `Imagine you're building an AI assistant that answers questions about Lumo's product documentation.` |
| 9. How these concepts connect (question) (constant 734) | `How does the AWS Inspector integration identify vulnerable packages?` | `How do I pair Lumo Buds Pro with a Windows laptop?` |

## B10. #8 Advanced agent architectures: the guide text and code (claim CLM-2026-12345)

### `advanced-agent-architectures`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| Intro: the running example (constant 6) | `an AI-powered security vulnerability analysis system` | `an AI-powered refund-claim system` |
| Intro: the running example (constant 7) | ` that receives vulnerability findings, investigates them, prioritizes risks, and generates remediation recommendations.` | ` that receives customer claims, investigates them, checks eligibility and fraud risk, and recommends a resolution.` |
| 1. What is a multi-agent handoff? (constant 13) | `For example, imagine a security analysis system:` | `For example, imagine a refund-claim system:` |
| 1. What is a multi-agent handoff? (constant 14) | `Research Agent: investigates vulnerabilities.` | `Research Agent: gathers order and delivery details.` |
| 1. What is a multi-agent handoff? (constant 15) | `Risk Assessment Agent: evaluates severity and business impact.` | `Risk Assessment Agent: checks eligibility and fraud risk.` |
| 1. What is a multi-agent handoff? (constant 16) | `Remediation Agent: recommends fixes.` | `Resolution Agent: recommends a refund or replacement.` |
| 1. How does it work? (request) (constant 21) | `"Analyze CVE-2026-12345 and recommend how to fix it."` | `"Review claim CLM-2026-12345 and recommend how to resolve it."` |
| 1. How does it work? (constant 24) | `It identifies that vulnerability research is required.` | `It identifies that the claim needs research.` |
| 1. How does it work? (constant 26) | `Research Agent gathers vulnerability details.` | `Research Agent gathers order details.` |
| 1. How does it work? (constant 28) | `Risk Assessment Agent evaluates severity and impact.` | `Risk Assessment Agent checks eligibility and fraud risk.` |
| 1. How does it work? (constant 29) | `It hands the results to the Remediation Agent.` | `It hands the results to the Resolution Agent.` |
| 1. How does it work? (constant 30) | `Remediation Agent suggests a fix.` | `Resolution Agent suggests a refund.` |
| 1. Handoff vs tool calling (table) (constant 40) | `Example: Fetch CVE details using an API.` | `Example: Fetch order details using an API.` |
| 1. Handoff vs tool calling (table) (constant 41) | `Example: Transfer vulnerability analysis to a security specialist agent.` | `Example: Transfer the claim to a fraud-review agent.` |
| 2. Orchestrator-worker: example (constant 73) | `Suppose you want to analyze 100 security vulnerabilities.` | `Suppose you want to review 100 refund claims.` |
| 2. Orchestrator-worker: example (constant 74) | `Instead of asking one agent to investigate all 100 findings sequentially:` | `Instead of asking one agent to investigate all 100 claims sequentially:` |
| 2. Orchestrator-worker: example (constant 76) | `Splits the findings into smaller batches.` | `Splits the claims into smaller batches.` |
| 2. Orchestrator-worker: example (constant 81) | `Worker 1: Analyzes vulnerabilities 1–25.` | `Worker 1: Reviews claims 1–25.` |
| 2. Orchestrator-worker: example (constant 82) | `Worker 2: Analyzes vulnerabilities 26–50.` | `Worker 2: Reviews claims 26–50.` |
| 2. Orchestrator-worker: example (constant 83) | `Worker 3: Analyzes vulnerabilities 51–75.` | `Worker 3: Reviews claims 51–75.` |
| 2. Orchestrator-worker: example (constant 84) | `Worker 4: Analyzes vulnerabilities 76–100.` | `Worker 4: Reviews claims 76–100.` |
| 2. When should you use it? (constant 104) | `Security vulnerability analysis.` | `Bulk claim review.` |
| 3.1 What is state? (constant 114) | `For our vulnerability analysis system, state might contain:` | `For our refund-claim system, state might contain:` |
| 3.1 What is state? (constant 128) | `After remediation:` | `After resolution:` |
| 3.2 What is a checkpoint? (constant 134) | `Imagine your agent is processing 1,000 vulnerabilities.` | `Imagine your agent is processing 1,000 claims.` |
| 3.2 What is a checkpoint? (constant 136) | `Completed research on 400 vulnerabilities.` | `Completed research on 400 claims.` |
| 3.2 What is a checkpoint? (constant 138) | `Not yet started remediation.` | `Not yet started resolution.` |
| 3.5 Checkpointer vs Store (constant 200) | `Checkpointer: Remember which vulnerability analysis steps have completed.` | `Checkpointer: Remember which claim-review steps have completed.` |
| 3.5 Checkpointer vs Store (constant 201) | `Store: Remember a user's preferred vulnerability report format across different conversations.` | `Store: Remember a user's preferred claim-report format across different conversations.` |
| 4. Heading (anchor changes, see “How to apply”) (constant 220) | `Real-world example: ServiceNow vulnerability remediation` | `Real-world example: high-value refunds` |
| 4. Real-world example (constant 221) | `Imagine an AI agent that identifies a critical vulnerability and recommends upgrading a production server.` | `Imagine an AI agent that reviews a refund claim and recommends a €780 refund, above the €500 limit for automatic refunds.` |
| 4. Real-world example (constant 222) | `Should the AI directly execute the upgrade?` | `Should the AI directly issue the refund?` |
| 4. Three common HITL patterns (approval) (constant 239) | `"Do you approve upgrading production server PROD-101?"` | `"Do you approve a €780 refund for claim CLM-2026-12398?"` |
| 5. What are stop conditions? (constant 282) | `An agent investigates a vulnerability.` | `An agent investigates a refund claim.` |
| 5. What are stop conditions? (constant 284) | `Searches vulnerability databases.` | `Searches order databases.` |
| 5. Common stop conditions (confidence threshold) (constant 315) | `Insufficient evidence to prioritize.` | `Insufficient evidence to decide the claim.` |
| 5. Common stop conditions (safety violation) (constant 318) | `Unauthorized production modification.` | `Unauthorized refund.` |
| 6. Common failure scenarios (API timeout) (constant 355) | `CVE API takes too long.` | `Orders API takes too long.` |
| 6.4 Idempotency (constant 414) | `If a timeout occurs after the ticket is created but before the agent receives the response, blindly retrying might create a duplicate ticket.` | `If a timeout occurs after the refund is issued but before the agent receives the response, blindly retrying might issue a duplicate refund.` |
| 7.4 LangGraph architecture (constant 603) | `This illustrates a workflow in which the risk assessment determines whether remediation is necessary.` | `This illustrates a workflow in which the risk assessment determines whether the claim moves on to a resolution.` |
| 8. Putting everything together (constant 608) | `Project: AI-powered vulnerability analysis and remediation system` | `Project: AI-powered refund-claim system` |
| 8. Putting everything together (constant 609) | `The system receives vulnerability findings from a security platform and automatically investigates, prioritizes, and recommends remediation.` | `The system receives customer claims from the help center and automatically investigates them, checks eligibility and fraud risk, and recommends a resolution.` |
| 8. “Where do our concepts fit?” table (orchestrator-worker) (constant 620) | `Orchestrator distributes findings to specialized workers.` | `Orchestrator distributes claims to specialized workers.` |
| 8. “Where do our concepts fit?” table (state) (constant 622) | `Stores CVE details, risk score and remediation status.` | `Stores order details, risk score and resolution status.` |

**Code block: 3.1 What is state? (state)** (block `c23827e7`)

Original:

```text
state = {
    "task_id": "TASK-101",
    "cve_id": "CVE-2026-12345",
    "research_result": None,
    "risk_score": None,
    "remediation": None,
    "approval_status": "pending",
    "current_step": "research"
}
```

Replacement:

```text
state = {
    "task_id": "TASK-101",
    "claim_id": "CLM-2026-12345",
    "research_result": None,
    "risk_score": None,
    "resolution": None,
    "approval_status": "pending",
    "current_step": "research"
}
```

**Code block: 3.1 What is state? (initially)** (block `a881c0e7`)

Original:

```text
{
    "research_result": None,
    "risk_score": None,
    "remediation": None
}
```

Replacement:

```text
{
    "research_result": None,
    "risk_score": None,
    "resolution": None
}
```

**Code block: 3.1 What is state? (after research)** (block `23d28636`)

Original:

```text
{
    "research_result": {
        "description": "Remote code execution vulnerability",
        "affected_version": "1.2.0"
    },
    "risk_score": None,
    "remediation": None
}
```

Replacement:

```text
{
    "research_result": {
        "description": "Blender arrived broken",
        "order_total": 49.99
    },
    "risk_score": None,
    "resolution": None
}
```

**Code block: 3.1 What is state? (after risk assessment: 0.08 = low fraud risk)** (block `fb88a22a`)

Original:

```text
{
    "research_result": {...},
    "risk_score": 9.8,
    "remediation": None
}
```

Replacement:

```text
{
    "research_result": {...},
    "risk_score": 0.08,
    "resolution": None
}
```

**Code block: 3.1 What is state? (after resolution)** (block `299729a9`)

Original:

```text
{
    "research_result": {...},
    "risk_score": 9.8,
    "remediation": "Upgrade to version 1.2.1"
}
```

Replacement:

```text
{
    "research_result": {...},
    "risk_score": 0.08,
    "resolution": "Refund €49.99"
}
```

**Code block: 3.4 LangGraph implementation** (block `e5d199cb`)

Original:

```text
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver


class State(TypedDict):
    question: str
    research: str
    answer: str


def research_node(state: State):
    return {
        "research": "Research completed"
    }


def answer_node(state: State):
    return {
        "answer": f"Based on: {state['research']}"
    }


builder = StateGraph(State)

builder.add_node("research", research_node)
builder.add_node("answer", answer_node)

builder.add_edge(START, "research")
builder.add_edge("research", "answer")
builder.add_edge("answer", END)

checkpointer = InMemorySaver()

graph = builder.compile(
    checkpointer=checkpointer
)

config = {
    "configurable": {
        "thread_id": "user-101"
    }
}

result = graph.invoke(
    {
        "question": "Analyze this vulnerability",
        "research": "",
        "answer": ""
    },
    config=config
)

print(result)
```

Replacement:

```text
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver


class State(TypedDict):
    question: str
    research: str
    answer: str


def research_node(state: State):
    return {
        "research": "Research completed"
    }


def answer_node(state: State):
    return {
        "answer": f"Based on: {state['research']}"
    }


builder = StateGraph(State)

builder.add_node("research", research_node)
builder.add_node("answer", answer_node)

builder.add_edge(START, "research")
builder.add_edge("research", "answer")
builder.add_edge("answer", END)

checkpointer = InMemorySaver()

graph = builder.compile(
    checkpointer=checkpointer
)

config = {
    "configurable": {
        "thread_id": "user-101"
    }
}

result = graph.invoke(
    {
        "question": "Review this refund claim",
        "research": "",
        "answer": ""
    },
    config=config
)

print(result)
```

**Code block: 4. LangGraph implementation (matches the visual's code preview)** (block `1e4fb987`)

Original:

```text
from langgraph.types import interrupt, Command

def approval_node(state):

    approved = interrupt({
        "question": "Approve production remediation?",
        "recommendation": state["remediation"]
    })

    return {
        "approved": approved
    }
```

Replacement:

```text
from langgraph.types import interrupt, Command

def approval_node(state):

    approved = interrupt({
        "question": "Approve refund over €500?",
        "recommendation": state["resolution"]
    })

    return {
        "approved": approved
    }
```

**Code block: 6.2 Fallback mechanism** (block `ecf18441`)

Original:

```text
try:
    result = primary_cve_api()

except TimeoutError:
    result = secondary_cve_api()
```

Replacement:

```text
try:
    result = primary_orders_api()

except TimeoutError:
    result = backup_orders_api()
```

**Code block: 6.3 Checkpoint recovery (status column kept at character 39)** (block `7de82b84`)

Original:

```text

Step 1: Fetch vulnerability data       ✓
Step 2: Research vulnerability         ✓
Step 3: Calculate risk score           ✓
Step 4: Generate remediation           ✗ FAILED
Step 5: Generate report                Pending

```

Replacement:

```text

Step 1: Fetch claim data               ✓
Step 2: Research claim                 ✓
Step 3: Calculate risk score           ✓
Step 4: Generate resolution            ✗ FAILED
Step 5: Generate report                Pending

```

**Code block: 6.4 Idempotency (an update that is safe to repeat)** (block `18798fe7`)

Original:

```text
update_ticket_status(
    ticket_id="INC-101",
    status="In Progress"
)
```

Replacement:

```text
update_claim_status(
    claim_id="CLM-2026-12345",
    status="In Review"
)
```

**Code block: 6.4 Idempotency (an action that isn't)** (block `6e628665`)

Original:

```text
create_remediation_ticket()
```

Replacement:

```text
issue_refund()
```

**Code block: 6.4 Idempotency (with a key)** (block `949749d8`)

Original:

```text
create_remediation_ticket(
    idempotency_key="CVE-2026-12345-PROD-101"
)
```

Replacement:

```text
issue_refund(
    idempotency_key="CLM-2026-12345-REFUND-1"
)
```

**Code block: 7.4 LangGraph architecture** (block `7f924f72`)

Original:

```text
from langgraph.graph import StateGraph, START, END

builder = StateGraph(State)

builder.add_node("research", research_agent)
builder.add_node("risk", risk_agent)
builder.add_node("remediation", remediation_agent)

builder.add_edge(START, "research")
builder.add_edge("research", "risk")

builder.add_conditional_edges(
    "risk",
    decide_next_step,
    {
        "remediate": "remediation",
        "finish": END
    }
)

builder.add_edge("remediation", END)

graph = builder.compile()
```

Replacement:

```text
from langgraph.graph import StateGraph, START, END

builder = StateGraph(State)

builder.add_node("research", research_agent)
builder.add_node("risk", risk_agent)
builder.add_node("resolution", resolution_agent)

builder.add_edge(START, "research")
builder.add_edge("research", "risk")

builder.add_conditional_edges(
    "risk",
    decide_next_step,
    {
        "resolve": "resolution",
        "finish": END
    }
)

builder.add_edge("resolution", END)

graph = builder.compile()
```

**Code block: 8. Step-by-step architecture (labels re-centred on the same columns)** (block `76e8c2d8`)

Original:

```text

                  User / Security Platform
                            |
                            v
                    Orchestrator Agent
                            |
                 Decompose the request
                            |
              +-------------+-------------+
              |             |             |
              v             v             v
         Research Agent  Risk Agent   Asset Agent
              |             |             |
              +-------------+-------------+
                            |
                            v
                   Result Aggregation
                            |
                            v
                  Remediation Agent
                            |
                            v
                    Safety Validation
                            |
                            v
                     Human Approval
                       /       \
                  Approved    Rejected
                     |           |
                     v           v
                Execute Fix   Stop / Revise
                     |
                     v
                Verify Fix
                     |
                     v
                 Final Report

```

Replacement:

```text

                  Customer / Help center
                            |
                            v
                    Orchestrator Agent
                            |
                 Decompose the request
                            |
              +-------------+-------------+
              |             |             |
              v             v             v
         Research Agent  Risk Agent  Customer Agent
              |             |             |
              +-------------+-------------+
                            |
                            v
                   Result Aggregation
                            |
                            v
                    Resolution Agent
                            |
                            v
                    Safety Validation
                            |
                            v
                     Human Approval
                       /       \
                  Approved    Rejected
                     |           |
                     v           v
                Issue Refund  Stop / Revise
                     |
                     v
               Verify Refund
                     |
                     v
                 Final Report

```

**Code block: 8. Suggested state structure** (block `2af31f31`)

Original:

```text
from typing import TypedDict, Optional, Any

class VulnerabilityState(TypedDict):

    task_id: str
    cve_id: str

    research_result: Optional[dict]
    asset_context: Optional[dict]

    risk_score: Optional[float]

    remediation_plan: Optional[str]

    approval_status: str

    execution_status: str

    retry_count: int

    errors: list[str]

    final_report: Optional[str]
```

Replacement:

```text
from typing import TypedDict, Optional, Any

class ClaimState(TypedDict):

    task_id: str
    claim_id: str

    research_result: Optional[dict]
    customer_context: Optional[dict]

    risk_score: Optional[float]

    resolution_plan: Optional[str]

    approval_status: str

    execution_status: str

    retry_count: int

    errors: list[str]

    final_report: Optional[str]
```

**Visual** (`assets/js/viz/topics/advanced-agent-architectures.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: stop-condition table, matching the guide | `ex: 'Insufficient evidence to prioritize'` | `ex: 'Insufficient evidence to decide the claim'` |
| Visual: stop-condition preset, matching the guide | `insufficient evidence to prioritize.' }` | `insufficient evidence to decide the claim.' }` |

## B11. #9 MCP and agent communication: sections 1–6 (GitHub issues, the library system, the code-review agent)

### `mcp-and-agent-communication`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 1.1 What is MCP? (GitHub is already in this list) (constant 22) | `Jira to create issues.` | `Google Calendar to create events.` |
| 1.3 MCP architecture: server examples (table) (constant 93) | `Jira` | `Google Calendar` |
| 1.3 MCP architecture: server examples (table) (constant 94) | `Create and update tickets` | `Create and update events` |
| 1.4 MCP communication flow (constant 100) | `"Find all open security vulnerabilities assigned to me in Jira."` | `"Find all open bugs assigned to me in GitHub."` |
| 1.4 MCP communication flow (user request) (constant 103) | `"Find all open security vulnerabilities assigned to me."` | `"Find all open bugs assigned to me."` |
| 1.4 MCP communication flow (LLM selects a tool) (constant 108) | `search_jira_issues` | `search_github_issues` |
| 1.4 MCP communication flow (MCP client) (constant 111) | `Sends a JSON-RPC tool-call request to the Jira MCP server.` | `Sends a JSON-RPC tool-call request to the GitHub MCP server.` |
| 1.4 MCP communication flow (MCP server) (constant 113) | `Validates the request and invokes the Jira API.` | `Validates the request and invokes the GitHub API.` |
| 1.4 MCP communication flow (constant 114) | `Jira API` | `GitHub API` |
| 1.4 MCP communication flow (constant 115) | `Returns matching vulnerability records.` | `Returns the matching issues.` |
| 1.4 MCP communication flow (constant 120) | `The important point is that the LLM generally does not directly connect to Jira. The MCP client and server handle the integration.` | `The important point is that the LLM generally does not directly connect to GitHub. The MCP client and server handle the integration.` |
| 2.1 What is an MCP client? (GitHub is already the first server) (constant 173) | `Jira MCP server.` | `Slack MCP server.` |
| 2.1 What is an MCP client? (diagram) (constant 181) | `Jira connection` | `Slack connection` |
| 2.1 What is an MCP client? (diagram) (constant 184) | `Jira Server` | `Slack Server` |
| 2.4 When should you build an MCP server? (constant 234) | `For example, one ServiceNow MCP server could be consumed by several compatible AI assistants rather than requiring every assistant to implement its own ServiceNow integration.` | `For example, one library MCP server could be consumed by several compatible AI assistants rather than requiring every assistant to implement its own library integration.` |
| 3.1 MCP tools (examples) (constant 252) | `Create a Jira ticket.` | `Create a GitHub issue.` |
| 3.1 MCP tools (examples) (constant 256) | `Update a vulnerability status.` | `Update a loan status.` |
| 3.2 MCP resources (examples) (constant 273) | `Vulnerability records.` | `Book records.` |
| 3.2 MCP resources (user question) (constant 297) | `"Explain how our vulnerability mapping works."` | `"Explain how our book records are organized."` |
| 3.2 MCP resources (constant 298) | `The AI could retrieve the ServiceNow vulnerability schema resource and use it to explain the relevant fields.` | `The AI could retrieve the library's book-schema resource and use it to explain the relevant fields.` |
| 3.3 MCP prompts (constant 302) | `For example, your ServiceNow MCP server might expose:` | `For example, your library MCP server might expose:` |
| 3.3 MCP prompts (prompt names) (constant 303) | `analyze_vulnerability` | `overdue_report` |
| 3.3 MCP prompts (prompt names) (constant 304) | `explain_integration_error` | `explain_late_fee` |
| 3.3 MCP prompts (prompt names) (constant 305) | `review_vulnerability_mapping` | `review_catalog_entry` |
| 3.3 MCP prompts (prompt names) (constant 306) | `generate_incident_summary` | `generate_monthly_summary` |
| 3.4 Tools vs resources vs prompts (scenario) (constant 339) | `"Analyze the critical vulnerabilities in my ServiceNow instance and generate a report."` | `"Analyze the overdue loans in our library system and generate a report."` |
| 3.4 Tools vs resources vs prompts (scenario) (constant 341) | `Use a resource to retrieve vulnerability schema information.` | `Use a resource to retrieve book schema information.` |
| 3.4 Tools vs resources vs prompts (scenario) (constant 342) | `Use a tool to fetch critical vulnerabilities.` | `Use a tool to fetch overdue loans.` |
| 4.1 What is A2A? (specialized agents) (constant 373) | `Security Agent.` | `Code Review Agent.` |
| 4.2 Why do we need A2A? (architecture) (constant 392) | `Security Agent` | `Code Review Agent` |
| 4.2 Why do we need A2A? (architecture) (constant 393) | `Reviews security` | `Reviews code` |
| 4.3 MCP vs A2A (table, matches the visual's quiz) (constant 433) | `Search Jira tickets` | `Search GitHub issues` |
| 4.3 MCP vs A2A (table, matches the visual's quiz) (constant 434) | `Ask a security agent to review code` | `Ask a code-review agent to review a pull request` |
| 4.4 A2A architecture (A2A server) (constant 443) | `Example: A security review agent running as an independent service.` | `Example: A code-review agent running as an independent service.` |
| 4.4 A2A architecture (Agent Card) (constant 456) | `This allows another agent to discover what the security agent can do.` | `This allows another agent to discover what the code-review agent can do.` |
| 4.4 A2A architecture (message) (constant 460) | `"Please review this Python API for SQL injection vulnerabilities."` | `"Please review this Python function for bugs and missing error handling."` |
| 4.4 A2A architecture (artifact examples) (constant 474) | `Security report.` | `Review report.` |
| 4.5 A2A workflow example (constant 479) | `Let's say the orchestrator wants a security agent to review an application.` | `Let's say the orchestrator wants a code-review agent to review a pull request.` |
| 4.6 MCP + A2A together (constant 486) | `Orchestrator Agent communicates with Security Agent using A2A.` | `Orchestrator Agent communicates with Code Review Agent using A2A.` |
| 4.6 MCP + A2A together (constant 487) | `Security Agent uses MCP to retrieve GitHub code.` | `Code Review Agent uses MCP to retrieve GitHub code.` |
| 4.6 MCP + A2A together (constant 488) | `Security Agent uses another MCP server to query vulnerability records.` | `Code Review Agent uses another MCP server to read the team's coding guidelines.` |
| 4.6 MCP + A2A together (constant 489) | `Security Agent returns its report to the Orchestrator through A2A.` | `Code Review Agent returns its report to the Orchestrator through A2A.` |
| 6.1 What is tool authorization? (constant 643) | `Imagine you have built a ServiceNow AI assistant with these tools:` | `Imagine you have built a library AI assistant with these tools:` |
| 6.1 Tools (table) (constant 646) | `get_vulnerability` | `get_book` |
| 6.1 Tools (table) (constant 647) | `Read vulnerability` | `Read book record` |
| 6.1 Tools (table) (constant 648) | `search_vulnerabilities` | `search_books` |
| 6.1 Tools (table) (constant 650) | `update_vulnerability` | `update_book` |
| 6.1 Tools (table) (constant 651) | `Update vulnerability` | `Update book record` |
| 6.1 Tools (table) (constant 652) | `delete_vulnerability` | `delete_book` |
| 6.1 Tools (table) (constant 653) | `Delete vulnerability` | `Delete book record` |
| 6.1 Tools (table) (constant 654) | `create_incident` | `create_loan` |
| 6.1 Tools (table) (constant 655) | `Create incident` | `Create loan` |
| 6.1 Three users (constant 657) | `Developer.` | `Member.` |
| 6.1 Three users (constant 658) | `Security Analyst.` | `Librarian.` |
| 6.1 What is tool authorization? (constant 662) | `A developer might be allowed to read vulnerabilities but not delete them. An administrator might be allowed to perform additional operations.` | `A member might be allowed to read book records but not delete them. An administrator might be allowed to perform additional operations.` |
| 6.2 Authentication vs authorization (examples) (constant 677) | `Can the user read vulnerabilities?` | `Can the user read book records?` |
| 6.2 Authentication vs authorization (examples) (constant 679) | `Can the agent delete an incident?` | `Can the agent delete a loan record?` |
| 6.2 Authentication vs authorization (example) (constant 695) | `delete_vulnerability` | `delete_book` |
| 6.3 RBAC (table) (constant 707) | `Developer` | `Member` |
| 6.3 RBAC (table) (constant 711) | `Security Analyst` | `Librarian` |
| 6.6 Human approval and authorization are different (constant 785) | `An AI agent wants to delete a production vulnerability record.` | `An AI agent wants to delete a book record from the catalog.` |

**Code block: 1.6 MCP protocol internals (request)** (block `3d879b5b`)

Original:

```text
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_jira_issues",
    "arguments": {
      "status": "Open",
      "type": "Vulnerability"
    }
  }
}
```

Replacement:

```text
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_github_issues",
    "arguments": {
      "status": "Open",
      "label": "bug"
    }
  }
}
```

**Code block: 1.6 MCP protocol internals (response)** (block `4d16683e`)

Original:

```text
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Found 12 open vulnerabilities."
      }
    ],
    "isError": false
  }
}
```

Replacement:

```text
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Found 12 open bugs."
      }
    ],
    "isError": false
  }
}
```

**Code block: 2.4 Building an MCP client (calls the §2.3 library server)** (block `f1eab561`)

Original:

```text
import asyncio

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():

    server_params = StdioServerParameters(
        command="python",
        args=["servicenow_server.py"]
    )

    async with stdio_client(server_params) as (read, write):

        async with ClientSession(read, write) as session:

            await session.initialize()

            # Discover available tools
            tools = await session.list_tools()

            print(tools)

            # Execute a tool
            result = await session.call_tool(
                "get_vulnerability",
                {
                    "vulnerability_id": "VUL12345"
                }
            )

            print(result)


asyncio.run(main())
```

Replacement:

```text
import asyncio

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main():

    server_params = StdioServerParameters(
        command="python",
        args=["library_server.py"]
    )

    async with stdio_client(server_params) as (read, write):

        async with ClientSession(read, write) as session:

            await session.initialize()

            # Discover available tools
            tools = await session.list_tools()

            print(tools)

            # Execute a tool
            result = await session.call_tool(
                "get_book",
                {
                    "book_id": "BOOK-12345"
                }
            )

            print(result)


asyncio.run(main())
```

**Code block: 3.1 MCP tools (example tool, same shape: three string parameters)** (block `c2b0c33e`)

Original:

```text
@mcp.tool()
def create_vulnerability(
    title: str,
    severity: str,
    description: str
) -> dict:

    # Call ServiceNow API here

    return {
        "success": True,
        "message": "Vulnerability created"
    }
```

Replacement:

```text
@mcp.tool()
def add_book(
    title: str,
    author: str,
    isbn: str
) -> dict:

    # Call the library API here

    return {
        "success": True,
        "message": "Book added"
    }
```

**Code block: 3.1 MCP tools (lifecycle)** (block `6c21c423`)

Original:

```text
LLM receives user request
          |
          v
Discovers available tools
          |
          v
Selects create_vulnerability
          |
          v
Generates arguments
          |
          v
MCP client calls MCP server
          |
          v
Server executes the function
          |
          v
Result returned to LLM
```

Replacement:

```text
LLM receives user request
          |
          v
Discovers available tools
          |
          v
Selects add_book
          |
          v
Generates arguments
          |
          v
MCP client calls MCP server
          |
          v
Server executes the function
          |
          v
Result returned to LLM
```

**Code block: 3.2 MCP resources (example resource)** (block `4b7b4b7c`)

Original:

```text
@mcp.resource("servicenow://vulnerabilities/schema")
def get_vulnerability_schema():

    return """
    Table: sn_vul_vulnerable_item

    Fields:
    - number
    - severity
    - state
    - first_found
    - last_found
    """
```

Replacement:

```text
@mcp.resource("library://books/schema")
def get_book_schema():

    return """
    Table: books

    Fields:
    - isbn
    - title
    - author
    - status
    - due_date
    """
```

**Code block: 3.2 MCP resources (URI)** (block `62089767`)

Original:

```text
servicenow://vulnerabilities/schema
```

Replacement:

```text
library://books/schema
```

**Code block: 3.3 MCP prompts (example prompt, five points as before)** (block `7972c980`)

Original:

```text
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("ServiceNow Assistant")


@mcp.prompt()
def analyze_vulnerability(vulnerability_id: str):

    return f"""
    Analyze vulnerability {vulnerability_id}.

    Explain:
    1. Severity
    2. Risk
    3. Affected asset
    4. Recommended remediation
    5. Business impact
    """
```

Replacement:

```text
from mcp.server.fastmcp import FastMCP

mcp = FastMCP("Library Assistant")


@mcp.prompt()
def overdue_report(member_id: str):

    return f"""
    Prepare an overdue report for member {member_id}.

    Explain:
    1. Books overdue
    2. Days late
    3. Fee owed
    4. Recommended action
    5. Effect on future borrowing
    """
```

**Code block: 4.4 A2A architecture (Agent Card, matches the visual's card)** (block `f6043031`)

Original:

```text
{
  "name": "Security Review Agent",
  "description": "Reviews code for security issues",
  "url": "https://security-agent.example.com",
  "version": "1.0.0",
  "skills": [
    {
      "id": "code-security-review",
      "name": "Code Security Review",
      "description": "Finds vulnerabilities in source code"
    }
  ]
}
```

Replacement:

```text
{
  "name": "Code Review Agent",
  "description": "Reviews code for bugs",
  "url": "https://review-agent.example.com",
  "version": "1.0.0",
  "skills": [
    {
      "id": "code-review",
      "name": "Code Review",
      "description": "Reviews pull requests for bugs and missing error handling"
    }
  ]
}
```

**Code block: 4.5 A2A workflow example (diagram)** (block `4a7fa002`)

Original:

```text
Orchestrator Agent
       |
       | 1. Discover agent
       v
Security Agent Card
       |
       | 2. Read capabilities
       v
Orchestrator Agent
       |
       | 3. Send task
       v
Security Agent
       |
       | 4. Process request
       v
Security Analysis
       |
       | 5. Return artifact
       v
Orchestrator Agent
       |
       v
Final response to user
```

Replacement:

```text
Orchestrator Agent
       |
       | 1. Discover agent
       v
Code Review Agent Card
       |
       | 2. Read capabilities
       v
Orchestrator Agent
       |
       | 3. Send task
       v
Code Review Agent
       |
       | 4. Process request
       v
Code Review
       |
       | 5. Return artifact
       v
Orchestrator Agent
       |
       v
Final response to user
```

**Code block: 6.3 ABAC rule (a role, the librarian's own branch, a resource classification)** (block `f7eb0d16`)

Original:

```text
Allow update if:

user.department == "Security"
AND
record.assigned_to == user.id
AND
record.environment == "Development"
```

Replacement:

```text
Allow update if:

user.role == "librarian"
AND
record.branch == user.branch
AND
record.collection == "General"
```

**Code block: 6.3 OAuth scopes** (block `9782c2d7`)

Original:

```text
vulnerability:read
vulnerability:update
incident:create
```

Replacement:

```text
books:read
books:update
loans:create
```

**Code block: 6.3 OAuth scopes (a token with…)** (block `612b3e7f`)

Original:

```text
vulnerability:read
```

Replacement:

```text
books:read
```

**Code block: 6.3 OAuth scopes (…should not authorize)** (block `23779009`)

Original:

```text
vulnerability:delete
```

Replacement:

```text
books:delete
```

**Code block: 6.5 Tool-level authorization (tools)** (block `141cb9d7`)

Original:

```text
@mcp.tool()
def get_vulnerability(vulnerability_id: str):

    # Read permission required
    return fetch_vulnerability(vulnerability_id)


@mcp.tool()
def update_vulnerability(
    vulnerability_id: str,
    status: str
):

    # Update permission required
    return update_record(vulnerability_id, status)


@mcp.tool()
def delete_vulnerability(vulnerability_id: str):

    # Administrator permission required
    return delete_record(vulnerability_id)
```

Replacement:

```text
@mcp.tool()
def get_book(book_id: str):

    # Read permission required
    return fetch_book(book_id)


@mcp.tool()
def update_book(
    book_id: str,
    status: str
):

    # Update permission required
    return update_record(book_id, status)


@mcp.tool()
def delete_book(book_id: str):

    # Administrator permission required
    return delete_record(book_id)
```

**Code block: 6.5 Tool-level authorization (authorize_tool)** (block `6576e495`)

Original:

```text
def authorize_tool(user, tool_name):

    permissions = {
        "developer": [
            "get_vulnerability"
        ],

        "security_analyst": [
            "get_vulnerability",
            "update_vulnerability"
        ],

        "admin": [
            "get_vulnerability",
            "update_vulnerability",
            "delete_vulnerability"
        ]
    }

    allowed_tools = permissions.get(
        user.role,
        []
    )

    if tool_name not in allowed_tools:
        raise PermissionError(
            "Tool execution not authorized"
        )

    return True
```

Replacement:

```text
def authorize_tool(user, tool_name):

    permissions = {
        "member": [
            "get_book"
        ],

        "librarian": [
            "get_book",
            "update_book"
        ],

        "admin": [
            "get_book",
            "update_book",
            "delete_book"
        ]
    }

    allowed_tools = permissions.get(
        user.role,
        []
    )

    if tool_name not in allowed_tools:
        raise PermissionError(
            "Tool execution not authorized"
        )

    return True
```

**Code block: 6.6 Human approval and authorization (diagram)** (block `fa43975a`)

Original:

```text
User Request
     |
     v
LLM selects delete_vulnerability
     |
     v
Authorization Check
     |
     +---- Denied ----> Reject request
     |
     v
Human Approval Required?
     |
     +---- Yes -------> Ask user
     |                     |
     |                     v
     |                 Approval?
     |                  /    \
     |                No      Yes
     |                |        |
     |              Reject     |
     |                         |
     +-------------------------+
               |
               v
         Execute Tool
               |
               v
         Verify Result
```

Replacement:

```text
User Request
     |
     v
LLM selects delete_book
     |
     v
Authorization Check
     |
     +---- Denied ----> Reject request
     |
     v
Human Approval Required?
     |
     +---- Yes -------> Ask user
     |                     |
     |                     v
     |                 Approval?
     |                  /    \
     |                No      Yes
     |                |        |
     |              Reject     |
     |                         |
     +-------------------------+
               |
               v
         Execute Tool
               |
               v
         Verify Result
```

**Visual** (`assets/js/viz/topics/mcp-and-agent-communication.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: server catalogue (mirrors the §1.3 table) | `{ id: 'jira', name: 'Jira', caps: ['Create tickets', 'Update tickets'], local: false, sys: 'Jira API' },` | `{ id: 'calendar', name: 'Google Calendar', caps: ['Create events', 'Update events'], local: false, sys: 'Calendar API' },` |
| Visual: servers shown first (mirrors §2.1's three clients) | `useState(['github', 'postgres', 'jira'])` | `useState(['github', 'postgres', 'slack'])` |
| Visual: server names | `server: 'Jira Assistant'` | `server: 'GitHub Assistant'` |
| Visual: server names × 2 | `server: 'ServiceNow Assistant'` | `server: 'Library Assistant'` |
| Visual: tools/list result | `tools: [{ name: 'search_jira_issues', description: 'Search Jira issues', inputSchema: { type: 'object', properties: { status: { type: 'string' }, type: { type: 'string' } } } }]` | `tools: [{ name: 'search_github_issues', description: 'Search GitHub issues', inputSchema: { type: 'object', properties: { status: { type: 'string' }, label: { type: 'string' } } } }]` |
| Visual: tools/call | `params: { name: 'search_jira_issues', arguments: { status: 'Open', type: 'Vulnerability' } }` | `params: { name: 'search_github_issues', arguments: { status: 'Open', label: 'bug' } }` |
| Visual: tools/call result note | `called the Jira API and returned structured content.` | `called the GitHub API and returned structured content.` |
| Visual: tools/call result | `text: 'Found 12 open vulnerabilities.'` | `text: 'Found 12 open bugs.'` |
| Visual: resource URI | `const uri = 'servicenow://vulnerabilities/schema';` | `const uri = 'library://books/schema';` |
| Visual: resources/list result | `name: 'get_vulnerability_schema'` | `name: 'get_book_schema'` |
| Visual: resources/read result | `text: 'Table: sn_vul_vulnerable_item\nFields: number, severity, state, first_found, last_found'` | `text: 'Table: books\nFields: isbn, title, author, status, due_date'` |
| Visual: prompts/list result | `prompts: [{ name: 'analyze_vulnerability', arguments: [{ name: 'vulnerability_id', required: true }] }]` | `prompts: [{ name: 'overdue_report', arguments: [{ name: 'member_id', required: true }] }]` |
| Visual: prompts/get | `params: { name: 'analyze_vulnerability', arguments: { vulnerability_id: 'VUL12345' } }` | `params: { name: 'overdue_report', arguments: { member_id: 'MEM-1024' } }` |
| Visual: prompts/get result | `text: 'Analyze vulnerability VUL12345. Explain: 1. Severity 2. Risk 3. Affected asset 4. Recommended remediation 5. Business impact'` | `text: 'Prepare an overdue report for member MEM-1024. Explain: 1. Books overdue 2. Days late 3. Fee owed 4. Recommended action 5. Effect on future borrowing'` |
| Visual: MCP vs A2A callout | `Example: search Jira tickets.` | `Example: search GitHub issues.` |
| Visual: roles | `{ value: 'developer', label: 'Developer', tools: ['get_vulnerability'], scopes: ['vulnerability:read'] },` | `{ value: 'member', label: 'Member', tools: ['get_book'], scopes: ['books:read'] },` |
| Visual: roles | `{ value: 'security_analyst', label: 'Security analyst', tools: ['get_vulnerability', 'update_vulnerability'], scopes: ['vulnerability:read', 'vulnerability:update'] },` | `{ value: 'librarian', label: 'Librarian', tools: ['get_book', 'update_book'], scopes: ['books:read', 'books:update'] },` |
| Visual: roles | `{ value: 'admin', label: 'Administrator', tools: ['get_vulnerability', 'update_vulnerability', 'delete_vulnerability'], scopes: ['vulnerability:read', 'vulnerability:update', 'vulnerability:delete'] },` | `{ value: 'admin', label: 'Administrator', tools: ['get_book', 'update_book', 'delete_book'], scopes: ['books:read', 'books:update', 'books:delete'] },` |
| Visual: tools | `{ value: 'get_vulnerability', label: 'get_vulnerability', scope: 'vulnerability:read' },` | `{ value: 'get_book', label: 'get_book', scope: 'books:read' },` |
| Visual: tools | `{ value: 'update_vulnerability', label: 'update_vulnerability', scope: 'vulnerability:update' },` | `{ value: 'update_book', label: 'update_book', scope: 'books:update' },` |
| Visual: tools | `{ value: 'delete_vulnerability', label: 'delete_vulnerability', scope: 'vulnerability:delete', destructive: true },` | `{ value: 'delete_book', label: 'delete_book', scope: 'books:delete', destructive: true },` |
| Visual: execution gate | `'The MCP server calls ServiceNow with its own credentials.'` | `'The MCP server calls the library system with its own credentials.'` |
| Visual: starting role | `const [role, setRole] = useState('security_analyst');` | `const [role, setRole] = useState('librarian');` |
| Visual: starting tool | `const [tool, setTool] = useState('update_vulnerability');` | `const [tool, setTool] = useState('update_book');` |
| Visual: RBAC grid | `${['get_vulnerability', 'update_vulnerability', 'delete_vulnerability'].map((tv) => {` | `${['get_book', 'update_book', 'delete_book'].map((tv) => {` |

## B12. #12 Reliability: idempotent tools (a QuickBite order placed twice)

### `reliability-and-observability`

**Guide text**

| Where | Original | Replacement |
|---|---|---|
| 3.1 What is idempotency? (constant 256) | `Consider an AI agent that creates a ServiceNow incident.` | `Consider an AI agent that places a food order on QuickBite.` |
| 3.1 What is idempotency? (constant 260) | `The ServiceNow API successfully creates the incident.` | `The QuickBite API successfully places the order.` |
| 3.1 What is idempotency? (constant 263) | `Now two incidents might be created.` | `Now two orders might be placed.` |
| 3.2 Without idempotency (problem) (constant 271) | ` One logical request created two incidents.` | ` One logical request placed two orders and charged the card twice.` |
| 3.2 With idempotency (expected behavior) (constant 276) | ` Only one incident is created.` | ` Only one order is placed.` |
| 3.4 Which operations should be idempotent? (table) (constant 297) | `Get incident details` | `Get order details` |
| 3.4 Which operations should be idempotent? (table) (constant 301) | `Update incident state to Closed` | `Update order status to Cancelled` |
| 3.4 Which operations should be idempotent? (table) (constant 303) | `Create incident` | `Place order` |
| 3.4 Which operations should be idempotent? (constant 312) | `Setting an incident's state to Closed multiple times generally produces the same final state.` | `Setting an order's status to Cancelled multiple times generally produces the same final state.` |
| 3.4 Which operations should be idempotent? (constant 313) | `Creating an incident multiple times does not.` | `Placing an order multiple times does not.` |

**Code block: 3.1 What is idempotency? (the call)** (block `bab14346`)

Original:

```text
Create Incident
```

Replacement:

```text
Place Order
```

**Code block: 3.2 Without idempotency** (block `144d762b`)

Original:

```text
Agent
  |
  v
Create Incident
  |
  v
Incident INC1001 created
  |
  v
Response timeout
  |
  v
Agent retries
  |
  v
Incident INC1002 created
```

Replacement:

```text
Agent
  |
  v
Place Order
  |
  v
Order QB-1001 placed
  |
  v
Response timeout
  |
  v
Agent retries
  |
  v
Order QB-1002 placed
```

**Code block: 3.2 With idempotency** (block `8e6b6799`)

Original:

```text
Agent
  |
  v
Create Incident
  |
  v
Idempotency Key: req-123
  |
  v
Incident INC1001 created
  |
  v
Response timeout
  |
  v
Agent retries with req-123
  |
  v
Return existing result
```

Replacement:

```text
Agent
  |
  v
Place Order
  |
  v
Idempotency Key: req-123
  |
  v
Order QB-1001 placed
  |
  v
Response timeout
  |
  v
Agent retries with req-123
  |
  v
Return existing result
```

**Code block: 3.3 How do you implement idempotency? (payload)** (block `7478ec86`)

Original:

```text
import uuid

idempotency_key = str(uuid.uuid4())

payload = {
    "short_description": "Server vulnerability detected",
    "idempotency_key": idempotency_key
}
```

Replacement:

```text
import uuid

idempotency_key = str(uuid.uuid4())

payload = {
    "restaurant": "Pasta Place",
    "items": ["Margherita pizza"],
    "idempotency_key": idempotency_key
}
```

**Code block: 3.3 How do you implement idempotency? (place_order(payload, key))** (block `3bf96796`)

Original:

```text
def create_incident(payload, key):

    existing = db.find_by_key(key)

    if existing:
        return existing.result

    incident = servicenow.create_incident(payload)

    db.save({
        "key": key,
        "result": incident
    })

    return incident
```

Replacement:

```text
def place_order(payload, key):

    existing = db.find_by_key(key)

    if existing:
        return existing.result

    order = quickbite.place_order(payload)

    db.save({
        "key": key,
        "result": order
    })

    return order
```

**Visual** (`assets/js/viz/topics/reliability-and-observability.js`)

| Where | Original | Replacement |
|---|---|---|
| Visual: which tools need protection (get) | `{ id: 'get', label: 'Get incident details', need: 'Naturally idempotent', tone: 'ok', outcome: 'Three reads return the same incident — no side effects.' },` | `{ id: 'get', label: 'Get order details', need: 'Naturally idempotent', tone: 'ok', outcome: 'Three reads return the same order — no side effects.' },` |
| Visual: which tools need protection (update) | `{ id: 'close', label: 'Update incident state to Closed', need: 'Can be idempotent', tone: 'info', outcome: 'Closed after the first call and still Closed after the third — same final state.' },` | `{ id: 'close', label: 'Update order status to Cancelled', need: 'Can be idempotent', tone: 'info', outcome: 'Cancelled after the first call and still Cancelled after the third — same final state.' },` |
| Visual: which tools need protection (create) | `{ id: 'create', label: 'Create incident', need: 'Requires protection', tone: 'warn', outcome: 'INC1001, INC1002 and INC1003 — three incidents for one request.' },` | `{ id: 'create', label: 'Place order', need: 'Requires protection', tone: 'warn', outcome: 'QB-1001, QB-1002 and QB-1003 — three orders for one request.' },` |

**Visual: idempotency demo, lanes and the simulation (the records are now orders QB-1001, QB-1002…)** (`assets/js/viz/topics/reliability-and-observability.js`)

Original:

```js
const LANE_TONE = { Agent: 'accent', Tool: 'info', ServiceNow: 'violet', Network: 'bad', Queue: 'orange', 'Worker A': 'blue', 'Worker B': 'pink', Store: 'ok' };

function runIdempotency(scenario, useKey, sameKey, atomic) {
  const events = [];
  const incidents = [];
  const store = new Map();
  const push = (lane, text, mood) => events.push({ lane, text, mood, count: incidents.length });
  const create = (by) => {
    const id = `INC${1001 + incidents.length}`;
    incidents.push({ id, by });
    return id;
  };
  if (scenario === 'timeout') {
    const call = (who, key) => {
      if (key && store.has(key)) {
        push('Tool', `${key} seen before → return existing ${store.get(key)}`, 'ok');
        return store.get(key);
      }
      if (key) push('Tool', `${key} not seen → execute`);
      const inc = create(who);
      push('ServiceNow', `${inc} created`, incidents.length > 1 ? 'bad' : 'ok');
      if (key) {
        store.set(key, inc);
        push('Tool', `save ${key} → ${inc}`);
      }
      return inc;
    };
    const k1 = useKey ? 'req-123' : null;
    push('Agent', `create_incident(${k1 ? 'idempotency_key="req-123"' : 'no key'})`);
    call('first call', k1);
    push('Network', 'response lost — the agent sees a timeout', 'bad');
    const k2 = useKey ? (sameKey ? 'req-123' : 'req-456') : null;
    push('Agent', `assumes failure → retries (${k2 ? `key "${k2}"` : 'no key'})`, 'warn');
    const inc = call('retry', k2);
    push('Agent', `receives ${inc}`, incidents.length > 1 ? 'bad' : 'ok');
  } else {
    push('Queue', 'delivers the same task twice (at-least-once delivery)', 'warn');
    if (!useKey) {
      push('ServiceNow', `${create('Worker A')} created by Worker A`);
      push('ServiceNow', `${create('Worker B')} created by Worker B`, 'bad');
    } else if (!atomic) {
      push('Worker A', 'look up req-123 → not found');
      push('Worker B', 'look up req-123 → not found (A has not saved yet)', 'warn');
      push('ServiceNow', `${create('Worker A')} created by Worker A`);
      push('ServiceNow', `${create('Worker B')} created by Worker B`, 'bad');
      push('Store', 'both save req-123 — too late, the duplicate exists', 'bad');
    } else {
      push('Worker A', 'INSERT req-123 (status = in_progress) ✓');
      push('Worker B', 'INSERT req-123 → unique-constraint violation → wait', 'ok');
      const inc = create('Worker A');
      push('ServiceNow', `${inc} created by Worker A`, 'ok');
      push('Store', `req-123 → ${inc} (status = done)`);
      push('Worker B', `returns the stored result ${inc}`, 'ok');
    }
  }
  return { events, incidents };
}
```

Replacement:

```js
const LANE_TONE = { Agent: 'accent', Tool: 'info', QuickBite: 'violet', Network: 'bad', Queue: 'orange', 'Worker A': 'blue', 'Worker B': 'pink', Store: 'ok' };

function runIdempotency(scenario, useKey, sameKey, atomic) {
  const events = [];
  const orders = [];
  const store = new Map();
  const push = (lane, text, mood) => events.push({ lane, text, mood, count: orders.length });
  const create = (by) => {
    const id = `QB-${1001 + orders.length}`;
    orders.push({ id, by });
    return id;
  };
  if (scenario === 'timeout') {
    const call = (who, key) => {
      if (key && store.has(key)) {
        push('Tool', `${key} seen before → return existing ${store.get(key)}`, 'ok');
        return store.get(key);
      }
      if (key) push('Tool', `${key} not seen → execute`);
      const order = create(who);
      push('QuickBite', `${order} placed`, orders.length > 1 ? 'bad' : 'ok');
      if (key) {
        store.set(key, order);
        push('Tool', `save ${key} → ${order}`);
      }
      return order;
    };
    const k1 = useKey ? 'req-123' : null;
    push('Agent', `place_order(${k1 ? 'idempotency_key="req-123"' : 'no key'})`);
    call('first call', k1);
    push('Network', 'response lost — the agent sees a timeout', 'bad');
    const k2 = useKey ? (sameKey ? 'req-123' : 'req-456') : null;
    push('Agent', `assumes failure → retries (${k2 ? `key "${k2}"` : 'no key'})`, 'warn');
    const order = call('retry', k2);
    push('Agent', `receives ${order}`, orders.length > 1 ? 'bad' : 'ok');
  } else {
    push('Queue', 'delivers the same task twice (at-least-once delivery)', 'warn');
    if (!useKey) {
      push('QuickBite', `${create('Worker A')} placed by Worker A`);
      push('QuickBite', `${create('Worker B')} placed by Worker B`, 'bad');
    } else if (!atomic) {
      push('Worker A', 'look up req-123 → not found');
      push('Worker B', 'look up req-123 → not found (A has not saved yet)', 'warn');
      push('QuickBite', `${create('Worker A')} placed by Worker A`);
      push('QuickBite', `${create('Worker B')} placed by Worker B`, 'bad');
      push('Store', 'both save req-123 — too late, the duplicate exists', 'bad');
    } else {
      push('Worker A', 'INSERT req-123 (status = in_progress) ✓');
      push('Worker B', 'INSERT req-123 → unique-constraint violation → wait', 'ok');
      const order = create('Worker A');
      push('QuickBite', `${order} placed by Worker A`, 'ok');
      push('Store', `req-123 → ${order} (status = done)`);
      push('Worker B', `returns the stored result ${order}`, 'ok');
    }
  }
  return { events, orders };
}
```

**Visual: idempotency demo, verdicts and the record panel** (`assets/js/viz/topics/reliability-and-observability.js`)

Original:

```js
const final = run.incidents.length;
  const change = (fn) => (v) => {
    fn(v);
    setShown(Infinity);
  };
  const opInfo = TOOL_OPS.find((o) => o.id === op);
  let verdict;
  if (final === 1) verdict = { tone: 'ok', icon: 'check-circle', title: 'One logical request → one incident.', text: scenario === 'timeout' ? 'The retry carried the same idempotency key, so the tool returned the stored result instead of executing again.' : 'The unique constraint let only one worker reserve the key; the other returned the stored result.' };
  else if (scenario === 'timeout' && useKey && !sameKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate — the retry used a new key.', text: 'A new key means a new operation. Generate the key once per logical operation and reuse it on every retry.' };
  else if (scenario === 'dup' && useKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate despite the key.', text: 'Check-then-insert is a race: both workers passed the lookup before either saved. Use a unique constraint or reservation in the same transaction.' };
  else verdict = { tone: 'bad', icon: 'x-circle', title: 'One logical request created two incidents.', text: 'Without an idempotency key the tool cannot tell a retry from a new request.' };

  return html`<div class="v-stack">
    <div class="ctl-row">
      <div>
        <div class="ctl__top"><label>What goes wrong</label></div>
        <${Segmented} label="Failure scenario" size="sm" value=${scenario} onChange=${change(setScenario)}
          options=${[{ value: 'timeout', label: 'Response times out → agent retries' }, { value: 'dup', label: 'Queue delivers the task twice' }]} />
      </div>
      <div class="v-stack" style=${{ gap: '8px' }}>
        <${Toggle} label="Send an idempotency key" checked=${useKey} onChange=${change(setUseKey)} />
        ${scenario === 'timeout'
          ? html`<${Toggle} label="Retry reuses the same key" hint="instead of generating a new one" checked=${sameKey} onChange=${change(setSameKey)} />`
          : html`<${Toggle} label="Atomic unique constraint on the key" hint="reserve the key inside a transaction" checked=${atomic} onChange=${change(setAtomic)} />`}
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list" size=${14} /> Step ${visible} of ${total}</p>
          <div class="v-row" style=${{ gap: '6px' }}>
            <button type="button" class="vbtn vbtn--icon" aria-label="Previous step" disabled=${visible <= 1} onClick=${() => setShown(Math.max(1, visible - 1))}><${Icon} name="step-back" size=${16} /></button>
            <button type="button" class="vbtn vbtn--icon" aria-label="Next step" disabled=${visible >= total} onClick=${() => setShown(visible + 1)}><${Icon} name="step-forward" size=${16} /></button>
            <${Button} size="sm" icon="rotate-ccw" onClick=${() => setShown(1)}>Step through<//>
            <${Button} size="sm" variant="ghost" onClick=${() => setShown(Infinity)}>Show all<//>
          </div>
        </div>
        <ol style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' }} aria-live="polite">
          ${run.events.slice(0, visible).map((e, i) => html`<li key=${`${scenario}-${i}`} style=${{ display: 'grid', gridTemplateColumns: '22px 108px minmax(0, 1fr)', gap: '8px', alignItems: 'center', fontSize: '13.5px',
            padding: '6px 8px', borderRadius: '8px', background: i === visible - 1 ? 'var(--surface)' : 'transparent', border: `1px solid ${i === visible - 1 ? 'var(--border-strong)' : 'transparent'}` }}>
            <span class="v-muted v-small">${i + 1}</span>
            <span style=${{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '1px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap',
              color: 'var(--text-2)', background: `color-mix(in srgb, ${tone(LANE_TONE[e.lane])} 15%, transparent)` }}>${dot(tone(LANE_TONE[e.lane]), 7)}${e.lane}</span>
            <span style=${{ color: e.mood === 'bad' ? 'var(--bad)' : e.mood === 'ok' ? 'var(--ok)' : e.mood === 'warn' ? 'var(--warn)' : 'var(--text)', minWidth: 0 }}>${e.text}</span>
          </li>`)}
        </ol>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="database" size=${14} /> ServiceNow incidents for this one request</p>
          <div class="v-row" style=${{ minHeight: '34px' }}>
            ${run.incidents.slice(0, count).map((inc, i) => html`<span key=${inc.id} class="v-chip is-on" style=${{ '--tone': i ? 'var(--bad)' : 'var(--ok)' }}>${inc.id}<span class="v-small" style=${{ color: 'var(--text-2)' }}>${inc.by}</span></span>`)}
```

Replacement:

```js
const final = run.orders.length;
  const change = (fn) => (v) => {
    fn(v);
    setShown(Infinity);
  };
  const opInfo = TOOL_OPS.find((o) => o.id === op);
  let verdict;
  if (final === 1) verdict = { tone: 'ok', icon: 'check-circle', title: 'One logical request → one order.', text: scenario === 'timeout' ? 'The retry carried the same idempotency key, so the tool returned the stored result instead of executing again.' : 'The unique constraint let only one worker reserve the key; the other returned the stored result.' };
  else if (scenario === 'timeout' && useKey && !sameKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate — the retry used a new key.', text: 'A new key means a new operation. Generate the key once per logical operation and reuse it on every retry.' };
  else if (scenario === 'dup' && useKey) verdict = { tone: 'bad', icon: 'x-circle', title: 'Duplicate despite the key.', text: 'Check-then-insert is a race: both workers passed the lookup before either saved. Use a unique constraint or reservation in the same transaction.' };
  else verdict = { tone: 'bad', icon: 'x-circle', title: 'One logical request placed two orders.', text: 'Without an idempotency key the tool cannot tell a retry from a new request.' };

  return html`<div class="v-stack">
    <div class="ctl-row">
      <div>
        <div class="ctl__top"><label>What goes wrong</label></div>
        <${Segmented} label="Failure scenario" size="sm" value=${scenario} onChange=${change(setScenario)}
          options=${[{ value: 'timeout', label: 'Response times out → agent retries' }, { value: 'dup', label: 'Queue delivers the task twice' }]} />
      </div>
      <div class="v-stack" style=${{ gap: '8px' }}>
        <${Toggle} label="Send an idempotency key" checked=${useKey} onChange=${change(setUseKey)} />
        ${scenario === 'timeout'
          ? html`<${Toggle} label="Retry reuses the same key" hint="instead of generating a new one" checked=${sameKey} onChange=${change(setSameKey)} />`
          : html`<${Toggle} label="Atomic unique constraint on the key" hint="reserve the key inside a transaction" checked=${atomic} onChange=${change(setAtomic)} />`}
      </div>
    </div>
    <div class="v-split">
      <div class="v-panel">
        <div class="v-row" style=${{ justifyContent: 'space-between', marginBottom: '10px' }}>
          <p class="v-panel__title" style=${{ margin: 0 }}><${Icon} name="list" size=${14} /> Step ${visible} of ${total}</p>
          <div class="v-row" style=${{ gap: '6px' }}>
            <button type="button" class="vbtn vbtn--icon" aria-label="Previous step" disabled=${visible <= 1} onClick=${() => setShown(Math.max(1, visible - 1))}><${Icon} name="step-back" size=${16} /></button>
            <button type="button" class="vbtn vbtn--icon" aria-label="Next step" disabled=${visible >= total} onClick=${() => setShown(visible + 1)}><${Icon} name="step-forward" size=${16} /></button>
            <${Button} size="sm" icon="rotate-ccw" onClick=${() => setShown(1)}>Step through<//>
            <${Button} size="sm" variant="ghost" onClick=${() => setShown(Infinity)}>Show all<//>
          </div>
        </div>
        <ol style=${{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '6px' }} aria-live="polite">
          ${run.events.slice(0, visible).map((e, i) => html`<li key=${`${scenario}-${i}`} style=${{ display: 'grid', gridTemplateColumns: '22px 108px minmax(0, 1fr)', gap: '8px', alignItems: 'center', fontSize: '13.5px',
            padding: '6px 8px', borderRadius: '8px', background: i === visible - 1 ? 'var(--surface)' : 'transparent', border: `1px solid ${i === visible - 1 ? 'var(--border-strong)' : 'transparent'}` }}>
            <span class="v-muted v-small">${i + 1}</span>
            <span style=${{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '1px 8px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, whiteSpace: 'nowrap',
              color: 'var(--text-2)', background: `color-mix(in srgb, ${tone(LANE_TONE[e.lane])} 15%, transparent)` }}>${dot(tone(LANE_TONE[e.lane]), 7)}${e.lane}</span>
            <span style=${{ color: e.mood === 'bad' ? 'var(--bad)' : e.mood === 'ok' ? 'var(--ok)' : e.mood === 'warn' ? 'var(--warn)' : 'var(--text)', minWidth: 0 }}>${e.text}</span>
          </li>`)}
        </ol>
      </div>
      <div class="v-stack">
        <div class="v-panel">
          <p class="v-panel__title"><${Icon} name="database" size=${14} /> QuickBite orders for this one request</p>
          <div class="v-row" style=${{ minHeight: '34px' }}>
            ${run.orders.slice(0, count).map((order, i) => html`<span key=${order.id} class="v-chip is-on" style=${{ '--tone': i ? 'var(--bad)' : 'var(--ok)' }}>${order.id}<span class="v-small" style=${{ color: 'var(--text-2)' }}>${order.by}</span></span>`)}
```

## B13. Text outside the text blocks: two quiz questions, a diagram grid and two web images

### `advanced-rag-concepts`

**Program text** (string literals in the guide's own rendering program, quotes included)

| Where | Original | Replacement |
|---|---|---|
| Quiz, question 1 | `"Why can BM25 outperform vector search when searching for a technical identifier such as STRY64948419?"` | `"Why can BM25 outperform vector search when searching for a technical identifier such as RC64948419?"` |

### `mcp-and-agent-communication`

**Program text** (string literals in the guide's own rendering program, quotes included)

| Where | Original | Replacement |
|---|---|---|
| 4.3 MCP vs A2A (the tools under “MCP”) | `"Jira"` | `"Google Calendar"` |

**Web images** (hidden in the adapted view; “Show original” brings them back)

| Where | Image (resolution id) | Shows |
|---|---|---|
| 5.2 Traditional tool calling vs computer use (API-driven tool calling) | `caeda85d-331b-5956-b5d3-e030ea256046` | an Atlassian community page about Jira project roles |
| 5.2 Traditional tool calling vs computer use (computer use) | `6a501449-4b60-543b-91b6-71a191bd9f68` | Atlassian's Jira product page |

### `reliability-and-observability`

**Program text** (string literals in the guide's own rendering program, quotes included)

| Where | Original | Replacement |
|---|---|---|
| Quiz, question 1 | `"An agent creates a ServiceNow incident, but the API response times out. The agent retries and creates a duplicate incident. What should you implement?"` | `"An agent places a QuickBite order, but the API response times out. The agent retries and places a duplicate order. What should you implement?"` |
| Quiz, question 1 (explanation) | `"An idempotency key identifies the same logical operation across retries, allowing the backend to return the existing result instead of creating another incident."` | `"An idempotency key identifies the same logical operation across retries, allowing the backend to return the existing result instead of placing another order."` |

## Left as they are

After every row above is applied, a scan of all ten guides (text, code and visuals) for the old
scenario's words finds only these, and leaves them on purpose:

- `advanced-agent-architectures` constant 27: “findings” means what the research agent found.
- `advanced-agent-architectures` constant 618: “findings” means what the research agent found.
- `mcp-and-agent-communication` constant 771: “confused-deputy vulnerabilities” is §6.4's own security term.
- Text that the clean view hides as the original asker's personal notes; “Show original” shows it
  as shared: `advanced-agent-architectures` constant 696; `mcp-and-agent-communication` constant 965; `mcp-and-agent-communication` constant 980.
- Generic wording the scan skips by design, for example an agent's “findings”, “security rules” and
  “prompt injection”, AWS SQS and AWS Textract in lists of tools, the #2 résumé example's “Alex”, #11's
  ticket category “Security” and its “IT security policy” document, and “Administrator” as a role.
