export type FriendlyKnowledgeError = {
  message: string;
  retryable: boolean;
};

type ParsedProviderError = {
  code?: number;
  status?: string;
  message?: string;
};

function tryParseJsonError(text: string, depth = 0): ParsedProviderError | null {
  if (depth > 2) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const candidate = (parsed.error && typeof parsed.error === "object"
      ? parsed.error
      : parsed) as Record<string, unknown>;
    const code = typeof candidate.code === "number" ? candidate.code : undefined;
    const status = typeof candidate.status === "string" ? candidate.status : undefined;
    const message = typeof candidate.message === "string" ? candidate.message : undefined;
    if (message && message.trim().startsWith("{")) {
      const inner = tryParseJsonError(message, depth + 1);
      if (inner) {
        return {
          code: inner.code ?? code,
          status: inner.status ?? status,
          message: inner.message ?? message,
        };
      }
    }
    return { code, status, message };
  } catch {
    return null;
  }
}

/**
 * Translates raw Gemini / network / application errors into calm, non-technical
 * messages suitable for end users in the Knowledge Base panel.
 */
export function friendlyKnowledgeSearchError(error: unknown): FriendlyKnowledgeError {
  const errObj = error && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const rawMessage = typeof error === "string"
    ? error
    : error instanceof Error
      ? error.message
      : typeof errObj?.message === "string"
        ? errObj.message
        : "";
  const directStatus = typeof errObj?.status === "number"
    ? errObj.status
    : typeof errObj?.code === "number"
      ? errObj.code
      : undefined;

  const parsed = tryParseJsonError(rawMessage);
  const code = parsed?.code ?? directStatus;
  const statusText = (parsed?.status ?? "").toUpperCase();
  const detailText = (parsed?.message ?? rawMessage).toLowerCase();

  // Preserve actionable local Settings messages (e.g. missing Gemini key or query model).
  if (!parsed && rawMessage.includes("Settings →")) {
    return {
      message: rawMessage.trim(),
      retryable: false,
    };
  }

  if (
    code === 503 ||
    statusText === "UNAVAILABLE" ||
    detailText.includes("high demand") ||
    detailText.includes("overloaded") ||
    detailText.includes("service unavailable")
  ) {
    return {
      message: "Knowledge search is temporarily busy. Please try again in a moment.",
      retryable: true,
    };
  }

  if (
    code === 429 ||
    statusText === "RESOURCE_EXHAUSTED" ||
    detailText.includes("rate limit") ||
    detailText.includes("too many requests") ||
    detailText.includes("quota")
  ) {
    return {
      message: "Too many search requests right now. Please wait a moment and try again.",
      retryable: true,
    };
  }

  if (
    code === 504 ||
    code === 408 ||
    statusText === "DEADLINE_EXCEEDED" ||
    detailText.includes("timed out") ||
    detailText.includes("timeout")
  ) {
    return {
      message: "Knowledge search took too long to respond. Please try again.",
      retryable: true,
    };
  }

  if (
    (code !== undefined && code >= 500) ||
    statusText === "INTERNAL"
  ) {
    return {
      message: "Knowledge search hit a temporary service issue. Please try again.",
      retryable: true,
    };
  }

  if (
    code === 401 ||
    code === 403 ||
    statusText === "UNAUTHENTICATED" ||
    statusText === "PERMISSION_DENIED" ||
    detailText.includes("api_key_invalid") ||
    detailText.includes("google_api_key") ||
    detailText.includes("api key")
  ) {
    return {
      message: "Google rejected the Gemini API key. Check your key in Settings → API Keys.",
      retryable: false,
    };
  }

  if (
    (code === 404 || statusText === "NOT_FOUND") &&
    detailText.includes("model")
  ) {
    return {
      message: "The configured Knowledge Query Model was not found. Check it in Settings → Google AI.",
      retryable: false,
    };
  }

  if (code === 400 || statusText === "INVALID_ARGUMENT") {
    return {
      message: "Couldn't process that question. Try rephrasing it and searching again.",
      retryable: false,
    };
  }

  if (
    detailText.includes("failed to fetch") ||
    detailText.includes("networkerror") ||
    detailText.includes("network error") ||
    detailText.includes("load failed")
  ) {
    return {
      message: "Couldn't reach the server. Check your internet connection and try again.",
      retryable: true,
    };
  }

  if (detailText.includes("project not found")) {
    return {
      message: "This project could not be found.",
      retryable: false,
    };
  }

  // Never show raw JSON or overly technical traces to end users.
  const trimmed = rawMessage.trim();
  const looksTechnical =
    !trimmed ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("[") ||
    trimmed.includes("\n") ||
    trimmed.length > 180 ||
    /\b(ECONN|ENOTFOUND|ETIMEDOUT|fetch failed|TypeError|SyntaxError)\b/i.test(trimmed) ||
    /Minified React error #\d+|omitted in production builds|An error occurred in the Server Components render/.test(trimmed);

  if (looksTechnical) {
    return {
      message: "Couldn't complete your search right now. Please try again.",
      retryable: true,
    };
  }

  return {
    message: trimmed,
    retryable: true,
  };
}
