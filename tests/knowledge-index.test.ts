import assert from "node:assert/strict";
import test from "node:test";
import { GoogleGenAI, UploadToFileSearchStoreOperation } from "@google/genai";
import { knowledgeMimeType, knowledgeRejectReason } from "../lib/knowledge-files.ts";
import {
  friendlyKnowledgeIndexError,
  isTransientKnowledgeIndexError,
  knowledgeCustomMetadata,
  knowledgeDocumentFilter,
  pollKnowledgeUpload,
  restoreFileSearchOperation,
} from "../lib/knowledge-index.ts";

test("resolves types from the file name and explains why binary datasets are skipped", () => {
  assert.equal(knowledgeMimeType("1-References/Table.CSV"), "text/csv");
  assert.equal(knowledgeMimeType("1-References/notes.qmd"), "text/plain");
  assert.equal(knowledgeMimeType("folder.pdf/README"), undefined);
  for (const extension of ["sav", "zsav", "dta", "sas7bdat"]) {
    assert.equal(knowledgeMimeType(`survey.${extension}`), undefined);
    assert.match(knowledgeRejectReason(`survey.${extension}`) ?? "", /2-Data/);
  }
});

test("trims provider metadata without changing document identity", () => {
  const metadata = knowledgeCustomMetadata("doc-1", `\u0000  1-References/${"😀".repeat(300)}.pdf`);
  assert.equal(metadata[0].stringValue, "doc-1");
  assert.equal(Array.from(metadata[1].stringValue).length, 256);
  assert.match(metadata[1].stringValue, /^1-References\//);
  assert.equal(Array.from(metadata[1].stringValue).at(-1), "😀");
});

test("restores the SDK operation prototype after a REST poll", () => {
  const restored = restoreFileSearchOperation({ name: "operations/abc" });
  assert.ok(restored instanceof UploadToFileSearchStoreOperation);
  assert.equal(restored.name, "operations/abc");
  assert.equal(restoreFileSearchOperation(restored), restored);
});

test("searches the indexed file version and still supports legacy documents", () => {
  const etag = '"123-100"';
  const version = knowledgeCustomMetadata("doc-1", "paper.pdf", etag)[2];
  assert.equal(knowledgeDocumentFilter({ id: "doc-1", operationSourceEtag: etag }), `${version.key}="${version.stringValue}"`);
  assert.notEqual(knowledgeDocumentFilter({ id: "doc-1", operationSourceEtag: '"456-100"' }), `${version.key}="${version.stringValue}"`);
  assert.equal(knowledgeDocumentFilter({ id: "doc-1", operationSourceEtag: null }), 'beeblio_document_id="doc-1"');
});

test("classifies interrupted polls and gives actionable metadata errors", () => {
  assert.equal(isTransientKnowledgeIndexError(new SyntaxError("Unexpected end of JSON input")), true);
  assert.equal(isTransientKnowledgeIndexError(new Error("Knowledge operation polling returned HTTP 503")), true);
  assert.equal(isTransientKnowledgeIndexError(new Error("Knowledge operation polling returned HTTP 403")), false);
  assert.match(friendlyKnowledgeIndexError(new Error("custom_metadata[1].string_value must be set")), /shorten the path/);
});

test("recovers a broken SDK poll through REST for the same upload", async (t) => {
  const apiKey = "test-key";
  const { operations } = new GoogleGenAI({ apiKey });
  const operation = restoreFileSearchOperation({ name: "fileSearchStores/test/operations/abc" });
  t.mock.method(operations, "get", async () => { throw new SyntaxError("Unexpected end of JSON input"); });
  const fetchMock = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/fileSearchStores/test/operations/abc");
    assert.equal(new Headers(init.headers).get("x-goog-api-key"), apiKey);
    return Response.json({ done: true, response: { documentName: "fileSearchStores/test/documents/abc" } });
  });

  const result = await pollKnowledgeUpload(operations, operation, apiKey, new AbortController().signal);
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(result.name, operation.name);
  assert.equal(result.done, true);
  assert.ok(result instanceof UploadToFileSearchStoreOperation);
});
