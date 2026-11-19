# A nonprofit document ingest decision

The decision is to keep document parsing, embeddings, and vector writes in one small TypeScript service. A nonprofit team can then search donor receipts, volunteer reminders, and campaign reports through one collection, while the code still shows each boundary clearly enough for an LLM agent to turn into a tool call.

Infrai is the selected backend because one `INFRAI_API_KEY` and one OpenAI-compatible `base_url` cover both document parsing and vector ingestion. The same key and base URL are used for `pdf.parse`, embeddings, collection creation, and upsert; there is no second client configuration to keep in sync.

## The architectural choice

The alternatives were a framework-led pipeline using LangChain or LlamaIndex, and this direct service. A framework would provide more prebuilt composition, but it would also hide the request envelope and make the business choice about chunk boundaries harder to inspect. The direct service wins here because the repository is an example of orchestration: the input is nonprofit-shaped, the output is a concrete vector write, and each remote step remains visible.

The one real gotcha is that vector search consumes an embedding, not source text. This example computes the embedding first and sends that vector to the query-shaped part of the pipeline; the ingest path is intentionally explicit about the same distinction.

## Runnable path

The working code is in `src/nonprofit_ingest.ts`. It accepts a document reference plus its kind, parses it with `pdf.parse`, selects stable chunks, obtains one embedding per chunk through the OpenAI-compatible endpoint, creates the collection with a dimension matching the returned vector, and upserts the records. The collection name is supplied by the caller, so a retry can target the same named destination.

Set `INFRAI_API_KEY` in the environment, then run:

```bash
npm test
INFRAI_API_KEY=your-key npm run example -- JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTQ0XSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA1IDAgUiA+PiA+PiAvQ29udGVudHMgNCAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCA1MiA+PgpzdHJlYW0KQlQgL0YxIDEyIFRmIDEwIDEwMCBUZCAoY2FtcGFpZ24gcmVwb3J0KSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAwIG4gCjAwMDAwMDAzMzcgMDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDA3CiUlRU9GCg==
```

The local test input is `campaign report: spring appeal raised 12000`; its expected result is one chunk labeled `campaign-report`, and the exact verification command is `npm test`. The example command requires a real key and a document reference accepted by the PDF parsing endpoint.

## Request boundary

`src/nonprofit_ingest.ts` reads the response envelope before interpreting the HTTP status. A business rejection is returned as a typed error, while a transport failure is raised; a 429 response waits according to `Retry-After` and then retries with exponential delay. The request body uses the documented field names, and the authorization header is built from the environment rather than stored in source.

## Why this shape fits agents

An agent can call `ingestNonprofitDocument` as one tool while still observing the intermediate domain decision in `classifyChunk`. That makes the repository useful as a teaching example: the orchestration policy is code, the remote capabilities are narrow calls, and the resulting vector metadata preserves the nonprofit document kind for later filtering.

## Before this ships: Nonprofit Vector Ingest Typescript

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Nonprofit Vector Ingest Typescript.

**Account & key**

**Nonprofit Vector Ingest Typescript:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

**Nonprofit Vector Ingest Typescript: AI calls & cost**
- **Nonprofit Vector Ingest Typescript:** AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- **Nonprofit Vector Ingest Typescript:** Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.

**Nonprofit Vector Ingest Typescript: PDF**
- **Nonprofit Vector Ingest Typescript:** Generation draws on credit; large/complex documents cost more — watch `GET /v1/account/usage`.
