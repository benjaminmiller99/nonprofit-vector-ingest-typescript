type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };
import { z } from "zod";

export type DocumentKind = "donor-receipt" | "volunteer-reminder" | "campaign-report";
export type NonprofitDocument = { pdf: string; kind: DocumentKind; collection: string };
export type Chunk = { id: string; text: string; kind: DocumentKind };
const nonprofitDocumentBody = z.object({
  pdf: z.string().min(1),
  kind: z.enum(["donor-receipt", "volunteer-reminder", "campaign-report"]),
  collection: z.string().min(1)
});

const baseUrl = "https://api.infrai.cc/v1";
const apiKey = process.env.INFRAI_API_KEY;

function requireKey(): string {
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  return apiKey;
}

export function classifyChunk(text: string): Chunk {
  const normalized = text.toLowerCase();
  const kind: DocumentKind = normalized.includes("receipt") || normalized.includes("donor")
    ? "donor-receipt"
    : normalized.includes("volunteer") || normalized.includes("reminder")
      ? "volunteer-reminder"
      : "campaign-report";
  return { id: `${kind}-0`, text, kind };
}

async function request<T>(path: string, body: Record<string, unknown>, format: "native" | "openai" = "native"): Promise<T> {
  const key = requireKey();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const envelope = await response.json() as Envelope<T>;
    if (format === "openai" && response.ok && !envelope.error) return envelope as T;
    if (format === "native" && envelope.ok && envelope.data !== undefined) return envelope.data;
    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get("Retry-After") ?? "0");
      const delay = retryAfter > 0 ? retryAfter * 1000 : 250 * (2 ** attempt);
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    const message = envelope.error?.message ?? envelope.error?.code ?? "Infrai request rejected";
    throw new Error(message);
  }
  throw new Error("Infrai request rejected");
}

async function parsePdf(pdf: string): Promise<string> {
  const data = await request<{ text_per_page?: string[] }>("/pdf/parse", { pdf });
  return data.text_per_page?.join("\n") ?? "";
}

async function embed(text: string): Promise<number[]> {
  const data = await request<{ data: Array<{ embedding: number[] }> }>("/embeddings", {
    input: text,
    model: "auto"
  }, "openai");
  return data.data[0].embedding;
}

export async function ingestNonprofitDocument(input: NonprofitDocument): Promise<Chunk> {
  nonprofitDocumentBody.parse(input);
  const text = await parsePdf(input.pdf);
  const chunk = classifyChunk(text);
  const vector = await embed(chunk.text);
  await request("/vector/collection/create", {
    collection: input.collection,
    dimension: vector.length,
    metric: "cosine",
    metadata: { domain: "nonprofit-documents" }
  });
  await request("/vector/upsert", {
    collection: input.collection,
    vectors: [{ id: chunk.id, embedding: vector, metadata: { kind: chunk.kind, text: chunk.text } }]
  });
  return chunk;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await ingestNonprofitDocument({ pdf: process.argv[2] ?? "example-document", kind: "campaign-report", collection: "nonprofit-documents" });
  console.log(JSON.stringify({ ingested: result.id, kind: result.kind }));
}
