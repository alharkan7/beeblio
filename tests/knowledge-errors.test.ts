import assert from "node:assert/strict";
import test from "node:test";

import { friendlyKnowledgeSearchError } from "../lib/knowledge-errors";

test("maps double-encoded Gemini 503 JSON error to a calm retryable message", () => {
  const raw = JSON.stringify({
    error: {
      message: JSON.stringify({
        error: {
          code: 503,
          message: "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
          status: "UNAVAILABLE",
        },
      }),
      code: 503,
      status: "Service Unavailable",
    },
  });
  const result = friendlyKnowledgeSearchError(new Error(raw));
  assert.equal(result.retryable, true);
  assert.equal(result.message, "Knowledge search is temporarily busy. Please try again in a moment.");
  assert.equal(result.message.includes("{"), false);
});

test("maps 429 rate-limit errors to a calm retryable message", () => {
  const result = friendlyKnowledgeSearchError(Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 }));
  assert.equal(result.retryable, true);
  assert.match(result.message, /Too many search requests/i);
});

test("maps client network failures to a connection message", () => {
  const result = friendlyKnowledgeSearchError(new TypeError("Failed to fetch"));
  assert.equal(result.retryable, true);
  assert.match(result.message, /internet connection/i);
});

test("hides unknown raw JSON blobs behind a generic fallback", () => {
  const result = friendlyKnowledgeSearchError(new Error('{"unexpected":{"trace":"stack"}}'));
  assert.equal(result.retryable, true);
  assert.equal(result.message, "Couldn't complete your search right now. Please try again.");
});

test("preserves local Settings guidance for missing key or model", () => {
  const missingKey = friendlyKnowledgeSearchError(
    new Error("Knowledge search needs a Google Gemini API key. Add one in Settings → API Keys."),
  );
  assert.equal(missingKey.retryable, false);
  assert.equal(missingKey.message, "Knowledge search needs a Google Gemini API key. Add one in Settings → API Keys.");

  const missingModel = friendlyKnowledgeSearchError(
    new Error("Set the knowledge query model in Settings → Google AI."),
  );
  assert.equal(missingModel.retryable, false);
  assert.equal(missingModel.message, "Set the knowledge query model in Settings → Google AI.");
});

test("maps invalid Gemini API key errors to Settings → API Keys guidance", () => {
  const result = friendlyKnowledgeSearchError(
    new Error(JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } })),
  );
  assert.equal(result.retryable, false);
  assert.match(result.message, /Settings → API Keys/);
});

test("maps Gemini 404 model-not-found errors to Settings → Google AI guidance", () => {
  const result = friendlyKnowledgeSearchError(
    new Error(JSON.stringify({ error: { code: 404, message: "models/gemini-2.5-flash is not found", status: "NOT_FOUND" } })),
  );
  assert.equal(result.retryable, false);
  assert.match(result.message, /Settings → Google AI/);
});
