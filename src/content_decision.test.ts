import { strict as assert } from "node:assert";
import { classifyChunk } from "./nonprofit_ingest.ts";

const result = classifyChunk("campaign report: spring appeal raised 12000");
assert.equal(result.kind, "campaign-report");
assert.equal(result.id, "campaign-report-0");
console.log("content decision: campaign-report-0");
