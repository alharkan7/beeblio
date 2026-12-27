import { ApiError, UploadToFileSearchStoreOperation, type GoogleGenAI } from "@google/genai";

const METADATA_STRING_MAX = 256;
type FileSearchOperationData = Omit<UploadToFileSearchStoreOperation, "_fromAPIResponse">;

function knowledgeVersion(documentId: string, sourceEtag: string) {
  return `${documentId}:${encodeURIComponent(sourceEtag)}`;
}

export function knowledgeCustomMetadata(documentId: string, filePath: string, sourceEtag?: string) {
  const cleanPath = filePath.replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  return [
    { key: "beeblio_document_id", stringValue: documentId },
    { key: "file_path", stringValue: Array.from(cleanPath).slice(0, METADATA_STRING_MAX).join("") || "document" },
    ...(sourceEtag ? [{ key: "beeblio_source_version", stringValue: knowledgeVersion(documentId, sourceEtag) }] : []),
  ];
}

export function knowledgeDocumentFilter(document: { id: string; operationSourceEtag: string | null }): string {
  return document.operationSourceEtag
    ? `beeblio_source_version="${knowledgeVersion(document.id, document.operationSourceEtag)}"`
    : `beeblio_document_id="${document.id}"`;
}

export class KnowledgeUploadTerminatedError extends Error {}

export function isMissingKnowledgeUpload(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 410);
}

export function restoreFileSearchOperation(operation: FileSearchOperationData) {
  return operation instanceof UploadToFileSearchStoreOperation
    ? operation
    : Object.assign(new UploadToFileSearchStoreOperation(), operation);
}

export function isTransientKnowledgeIndexError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return error instanceof SyntaxError ||
    /unexpected end of json|_fromAPIResponse is not a function|failed to fetch|fetch failed|network|econnreset|socket hang up|\b(429|500|502|503|504)\b/i.test(message);
}

export async function pollKnowledgeUpload(
  operations: GoogleGenAI["operations"],
  operation: UploadToFileSearchStoreOperation,
  apiKey: string,
  signal: AbortSignal,
) {
  try {
    return restoreFileSearchOperation(await operations.get({ operation, config: { abortSignal: signal } }));
  } catch (error) {
    if (!isTransientKnowledgeIndexError(error) || !operation.name) throw error;
    // The SDK can fail while decoding a response. Ask for the same operation
    // directly so a transient polling failure does not upload the file again.
    const resource = operation.name.split("/").map(encodeURIComponent).join("/");
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${resource}`, {
      headers: { "x-goog-api-key": apiKey },
      redirect: "error",
      signal,
    });
    if (!response.ok) {
      throw new ApiError({ message: `Knowledge operation polling returned HTTP ${response.status}`, status: response.status });
    }
    const result = await response.json() as FileSearchOperationData | null;
    if (!result || typeof result !== "object" || (!result.name && typeof result.done !== "boolean")) {
      throw new SyntaxError("Invalid Knowledge operation response");
    }
    return restoreFileSearchOperation({ ...result, name: result.name ?? operation.name });
  }
}

export function friendlyKnowledgeIndexError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Knowledge indexing failed";
  if (/mime type must be in a valid|mime_type/i.test(message)) {
    return "This file's type could not be indexed. Convert it to PDF, DOCX, CSV, or plain text and try again.";
  }
  if (/custom_metadata/i.test(message) && /string_value/i.test(message)) {
    return "This file's path could not be stored with the Knowledge index. Rename or shorten the path and retry.";
  }
  if (isTransientKnowledgeIndexError(error)) return "Knowledge indexing was interrupted. Retry the file.";
  return message.slice(0, 1000);
}
