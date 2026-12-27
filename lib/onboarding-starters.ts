import { DATA_DIRECTORY, REFERENCES_DIRECTORY } from "./research-workspace";
import { workspaceFileExtension } from "./workspace-file-path";

const DATASET_EXTENSIONS = ["sav", "dta", "sas7bdat", "zsav", "csv", "xlsx"];
const STARTER_EXTENSIONS = [...DATASET_EXTENSIONS, "pdf", "docx"];

export const DATASET_FILE_ACCEPT = DATASET_EXTENSIONS.map((extension) => `.${extension}`).join(",");
export const STARTER_FILE_ACCEPT = STARTER_EXTENSIONS.map((extension) => `.${extension}`).join(",");

const DATASET_PROMPT =
  "Inspect this dataset, run descriptive statistics and assumption checks in Python, and generate a publication-ready chart.";

export type SuggestedPrompt = { label: string; prompt: string; needs?: "dataset" | "details" };

export const FIRST_TASK_PROMPTS: readonly SuggestedPrompt[] = [
  { label: "Analyze my dataset", prompt: DATASET_PROMPT, needs: "dataset" },
  {
    label: "Build a literature matrix",
    prompt: "Search peer-reviewed papers on [my topic], compare methods and findings, and build a literature matrix.",
    needs: "details",
  },
  {
    label: "Draft a paper section with citations",
    prompt: "Help me outline and draft an Introduction section on [my topic] with verified citations ready for Word DOCX export with Zotero fields.",
    needs: "details",
  },
  {
    label: "Explain & visualize a finding",
    prompt: "Run an exploratory Python analysis on this dataset and create a clear figure with a caption.",
    needs: "dataset",
  },
];

export function isDatasetFile(filePath: string): boolean {
  return DATASET_EXTENSIONS.includes(workspaceFileExtension(filePath));
}

export function isStarterFile(filePath: string): boolean {
  return STARTER_EXTENSIONS.includes(workspaceFileExtension(filePath));
}

export function starterUploadDirectory(fileName: string): string {
  return isDatasetFile(fileName) ? DATA_DIRECTORY : REFERENCES_DIRECTORY;
}

export function starterPromptForFile(fileName: string): string {
  if (isDatasetFile(fileName)) return DATASET_PROMPT;
  if (workspaceFileExtension(fileName) === "pdf") {
    return "Summarize this paper's methodology, key findings, and limitations, and add it to my literature matrix.";
  }
  return "Read this document and help me outline the next writing step with verified citations ready for Word DOCX export with Zotero fields.";
}

export function placeholderRange(prompt: string): { start: number; end: number } | null {
  const match = /\[my topic\]/.exec(prompt);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

export function assistantClosedCookieName(projectId: string): string {
  return `beeblio:${projectId}:assistant-closed`;
}

export function shouldOpenAssistantOnEntry(
  opensConversation: boolean,
  hasConversation: boolean,
  closedByUser: boolean,
): boolean {
  return opensConversation || (!hasConversation && !closedByUser);
}
