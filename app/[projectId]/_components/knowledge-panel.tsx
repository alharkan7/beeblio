"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronDown,
  Copy,
  FileText,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { MessageResponse } from "@/components/ai-elements/message";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorDetail } from "@/lib/error-detail";
import type {
  KnowledgeDocumentDTO,
  KnowledgeQueryDetailDTO,
  KnowledgeQuerySummaryDTO,
  KnowledgeSearchResult,
} from "@/lib/knowledge";
import {
  friendlyKnowledgeSearchError,
  type FriendlyKnowledgeError,
} from "@/lib/knowledge-errors";
import { acceptsKnowledgeFile, knowledgeRejectReason, KNOWLEDGE_MAX_FILE_BYTES } from "@/lib/knowledge-files";
import { knowledgeHistoryPreview } from "@/lib/knowledge-history-preview";
import { REFERENCES_DIRECTORY } from "@/lib/research-workspace";
import { cn } from "@/lib/utils";
import { getWorkspaceDragPaths } from "@/lib/workspace-drag";
import { uploadWorkspaceFile } from "@/lib/workspace-upload";
import {
  addFileToKnowledge,
  deleteKnowledgeHistoryEntry,
  getKnowledgeHistoryEntry,
  listKnowledgeDocuments,
  listKnowledgeHistory,
  removeFileFromKnowledge,
} from "../knowledge-actions";
import { listAllFiles, type FileEntry } from "../file-actions";

const KNOWLEDGE_TABS = [
  { id: "knowledge", label: "Knowledge", icon: BookMarked },
  { id: "history", label: "History", icon: History },
] as const;

type KnowledgeTab = (typeof KNOWLEDGE_TABS)[number]["id"];
const knowledgeTabIds = new Set<KnowledgeTab>(KNOWLEDGE_TABS.map(({ id }) => id));

function rememberedKnowledgeTab(projectId: string): KnowledgeTab {
  try {
    const value = window.localStorage.getItem(`beeblio:${projectId}:knowledge-tab`);
    return value && knowledgeTabIds.has(value as KnowledgeTab) ? (value as KnowledgeTab) : "knowledge";
  } catch {
    return "knowledge";
  }
}

type KnowledgePanelSnapshot = {
  documents: KnowledgeDocumentDTO[];
  files: FileEntry[];
};

type KnowledgeHistorySnapshot = {
  items: KnowledgeQuerySummaryDTO[];
  hasMore: boolean;
};

// Navigation rail content is remounted when switching activities. Keep the
// latest successful results available so revisiting Knowledge is instant while
// background refreshes reconcile with the server.
const knowledgePanelCache = new Map<string, KnowledgePanelSnapshot>();
const knowledgeSearchCache = new Map<string, { query: string; result: KnowledgeSearchResult }>();
const knowledgeHistoryCache = new Map<string, KnowledgeHistorySnapshot>();
const knowledgeDetailCache = new Map<string, KnowledgeQueryDetailDTO>();
const knowledgeSelectedHistoryCache = new Map<string, string | null>();

function bytes(value: number) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function summarizeDetail(entry: KnowledgeQueryDetailDTO): KnowledgeQuerySummaryDTO {
  return {
    id: entry.id,
    query: entry.query,
    answerPreview: knowledgeHistoryPreview(entry.answer),
    citationCount: entry.citations.length,
    createdAt: entry.createdAt,
  };
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 45) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, sameYear
    ? { month: "short", day: "numeric" }
    : { month: "short", day: "numeric", year: "numeric" });
}

function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function KnowledgePanel({ projectId, initialDocuments, initialFiles, onOpenFile }: {
  projectId: string;
  initialDocuments?: KnowledgeDocumentDTO[];
  initialFiles?: FileEntry[];
  onOpenFile: (file: FileEntry, pinned?: boolean) => void;
}) {
  const cachedSnapshot = knowledgePanelCache.get(projectId);
  const cachedSearch = knowledgeSearchCache.get(projectId);
  const cachedHistory = knowledgeHistoryCache.get(projectId);
  const cachedSelectedHistoryId = knowledgeSelectedHistoryCache.get(projectId) ?? null;

  const [tab, setTab] = useState<KnowledgeTab>("knowledge");
  const [documents, setDocuments] = useState<KnowledgeDocumentDTO[]>(() => cachedSnapshot?.documents ?? initialDocuments ?? []);
  const [files, setFiles] = useState<FileEntry[]>(() => cachedSnapshot?.files ?? initialFiles ?? []);
  const [query, setQuery] = useState(() => cachedSearch?.query ?? "");
  const [searchResult, setSearchResult] = useState<KnowledgeSearchResult | null>(() => cachedSearch?.result ?? null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<FriendlyKnowledgeError>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [documentToRemove, setDocumentToRemove] = useState<KnowledgeDocumentDTO | null>(null);
  const [loading, setLoading] = useState(() => !cachedSnapshot && initialDocuments === undefined);
  const [busyPaths, setBusyPaths] = useState<Set<string>>(() => new Set());
  const [isDragging, setIsDragging] = useState(false);

  const [historyItems, setHistoryItems] = useState<KnowledgeQuerySummaryDTO[]>(() => cachedHistory?.items ?? []);
  const [historyHasMore, setHistoryHasMore] = useState(() => cachedHistory?.hasMore ?? false);
  const [historyLoading, setHistoryLoading] = useState(() => !cachedHistory);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyFilter, setHistoryFilter] = useState("");
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(() => cachedSelectedHistoryId);
  const [selectedDetail, setSelectedDetail] = useState<KnowledgeQueryDetailDTO | null>(() =>
    cachedSelectedHistoryId ? knowledgeDetailCache.get(cachedSelectedHistoryId) ?? null : null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState<KnowledgeQuerySummaryDTO | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  const searchRequestRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const activeProjectIdRef = useRef(projectId);
  activeProjectIdRef.current = projectId;

  const selectTab = useCallback((next: KnowledgeTab) => {
    setTab(next);
    try {
      window.localStorage.setItem(`beeblio:${projectId}:knowledge-tab`, next);
    } catch {
      // Tab memory is best-effort.
    }
  }, [projectId]);

  const prevProjectIdRef = useRef(projectId);
  useEffect(() => {
    setTab(rememberedKnowledgeTab(projectId));
    if (prevProjectIdRef.current === projectId) return;
    prevProjectIdRef.current = projectId;
    searchRequestRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    const nextSnapshot = knowledgePanelCache.get(projectId);
    const nextSearch = knowledgeSearchCache.get(projectId);
    const nextHistory = knowledgeHistoryCache.get(projectId);
    const nextSelectedId = knowledgeSelectedHistoryCache.get(projectId) ?? null;
    setDocuments(nextSnapshot?.documents ?? initialDocuments ?? []);
    setFiles(nextSnapshot?.files ?? initialFiles ?? []);
    setLoading(!nextSnapshot && initialDocuments === undefined);
    setQuery(nextSearch?.query ?? "");
    setSearchResult(nextSearch?.result ?? null);
    setIsSearching(false);
    setSearchError(undefined);
    setHistoryItems(nextHistory?.items ?? []);
    setHistoryHasMore(nextHistory?.hasMore ?? false);
    setHistoryLoading(!nextHistory);
    setHistoryFilter("");
    setSelectedHistoryId(nextSelectedId);
    setSelectedDetail(nextSelectedId ? knowledgeDetailCache.get(nextSelectedId) ?? null : null);
    setDetailLoading(false);
  }, [initialDocuments, initialFiles, projectId]);

  const selectHistoryEntry = useCallback((entryId: string | null) => {
    knowledgeSelectedHistoryCache.set(projectId, entryId);
    setSelectedHistoryId(entryId);
    if (!entryId) {
      setSelectedDetail(null);
      setDetailLoading(false);
      return;
    }
    const cached = knowledgeDetailCache.get(entryId);
    setSelectedDetail(cached ?? null);
    setDetailLoading(!cached);
  }, [projectId]);

  useEffect(() => {
    if (!selectedHistoryId) {
      setSelectedDetail(null);
      setDetailLoading(false);
      return;
    }
    const cached = knowledgeDetailCache.get(selectedHistoryId);
    if (cached) {
      setSelectedDetail(cached);
      setDetailLoading(false);
      return;
    }
    let active = true;
    setSelectedDetail(null);
    setDetailLoading(true);
    void getKnowledgeHistoryEntry(projectId, selectedHistoryId)
      .then((detail) => {
        if (!active) return;
        if (detail) {
          knowledgeDetailCache.set(detail.id, detail);
          setSelectedDetail(detail);
        } else {
          setSelectedDetail(null);
        }
      })
      .catch((error) => {
        if (!active) return;
        toast.error("Could not load saved answer", { description: errorDetail(error) });
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, selectedHistoryId]);

  const clearSearch = useCallback(() => {
    searchRequestRef.current += 1;
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    knowledgeSearchCache.delete(projectId);
    setQuery("");
    setSearchResult(null);
    setSearchError(undefined);
    setIsSearching(false);
  }, [projectId]);

  useEffect(() => () => searchAbortRef.current?.abort(), []);

  const refresh = useCallback(async () => {
    try {
      const [nextDocuments, entries] = await Promise.all([listKnowledgeDocuments(projectId), listAllFiles(projectId)]);
      knowledgePanelCache.set(projectId, { documents: nextDocuments, files: entries });
      if (activeProjectIdRef.current !== projectId) return;
      setDocuments(nextDocuments);
      setFiles(entries);
    } catch (error) {
      if (activeProjectIdRef.current !== projectId) return;
      // A fixed id, because this runs on a timer while files index: a failing
      // agent should update one toast, not stack a new one every few seconds.
      toast.error("Could not load Knowledge", { id: "knowledge-load-failed", description: errorDetail(error) });
    } finally {
      if (activeProjectIdRef.current === projectId) setLoading(false);
    }
  }, [projectId]);

  const refreshHistory = useCallback(async () => {
    try {
      const page = await listKnowledgeHistory(projectId, { limit: 50 });
      knowledgeHistoryCache.set(projectId, page);
      if (activeProjectIdRef.current !== projectId) return;
      setHistoryItems(page.items);
      setHistoryHasMore(page.hasMore);
    } catch (error) {
      if (activeProjectIdRef.current !== projectId) return;
      toast.error("Could not load Q&A history", { description: errorDetail(error) });
    } finally {
      if (activeProjectIdRef.current === projectId) setHistoryLoading(false);
    }
  }, [projectId]);

  const loadMoreHistory = async () => {
    const oldest = historyItems.at(-1);
    if (!oldest || historyLoadingMore || !historyHasMore) return;
    setHistoryLoadingMore(true);
    try {
      const page = await listKnowledgeHistory(projectId, { limit: 50, before: oldest.createdAt });
      if (activeProjectIdRef.current !== projectId) return;
      setHistoryItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [...current, ...page.items.filter((item) => !seen.has(item.id))];
        knowledgeHistoryCache.set(projectId, { items: merged, hasMore: page.hasMore });
        return merged;
      });
      setHistoryHasMore(page.hasMore);
    } catch (error) {
      if (activeProjectIdRef.current !== projectId) return;
      toast.error("Could not load more history", { description: errorDetail(error) });
    } finally {
      if (activeProjectIdRef.current === projectId) setHistoryLoadingMore(false);
    }
  };

  useEffect(() => {
    void refresh();
    void refreshHistory();
    const onChanged = () => void refresh();
    window.addEventListener("beeblio:knowledge-changed", onChanged);
    window.addEventListener("beeblio:workspace-changed", onChanged);
    return () => {
      window.removeEventListener("beeblio:knowledge-changed", onChanged);
      window.removeEventListener("beeblio:workspace-changed", onChanged);
    };
  }, [refresh, refreshHistory]);

  useEffect(() => {
    if (!documents.some((document) => document.status === "indexing" || document.status === "removing")) return;
    const timer = window.setInterval(() => void refresh(), 2_500);
    return () => window.clearInterval(timer);
  }, [documents, refresh]);

  const availableFiles = useMemo(() => files.filter((file) => !file.isDir && acceptsKnowledgeFile(file.name)), [files]);
  const filteredAvailableFiles = useMemo(() => {
    const search = pickerQuery.trim().toLocaleLowerCase();
    return search ? availableFiles.filter((file) => file.name.toLocaleLowerCase().includes(search) || file.path.toLocaleLowerCase().includes(search)) : availableFiles;
  }, [availableFiles, pickerQuery]);
  const readyCount = useMemo(() => documents.filter((document) => document.status === "ready").length, [documents]);

  const filteredHistoryItems = useMemo(() => {
    const term = historyFilter.trim().toLocaleLowerCase();
    if (!term) return historyItems;
    return historyItems.filter(
      (item) =>
        item.query.toLocaleLowerCase().includes(term) ||
        item.answerPreview.toLocaleLowerCase().includes(term),
    );
  }, [historyFilter, historyItems]);

  const selectedSummary = useMemo(
    () => (selectedHistoryId ? historyItems.find((item) => item.id === selectedHistoryId) ?? null : null),
    [historyItems, selectedHistoryId],
  );

  const runSearch = useCallback(async (rawQuery: string) => {
    const submittedQuery = rawQuery.trim();
    if (submittedQuery.length < 2 || isSearching || readyCount === 0) return;
    const requestId = ++searchRequestRef.current;
    const abortController = new AbortController();
    searchAbortRef.current = abortController;
    selectTab("knowledge");
    setQuery(submittedQuery);
    setIsSearching(true);
    setSearchError(undefined);
    setSearchResult({ answer: "", citations: [] });
    try {
      const response = await fetch("/api/knowledge/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, query: submittedQuery }),
        signal: abortController.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw Object.assign(new Error(body?.error ?? "Knowledge search failed."), { status: response.status });
      }
      if (!response.body) throw new Error("Knowledge search did not return a stream.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      const handleEvent = (line: string) => {
        const event = JSON.parse(line) as
          | { type: "delta"; text: string }
          | { type: "result"; result: KnowledgeSearchResult; entry?: KnowledgeQueryDetailDTO }
          | { type: "error"; message: string; retryable?: boolean };
        if (requestId !== searchRequestRef.current) return;
        if (event.type === "delta") {
          setSearchResult((current) => ({ answer: (current?.answer ?? "") + event.text, citations: current?.citations ?? [] }));
        } else if (event.type === "result") {
          completed = true;
          knowledgeSearchCache.set(projectId, { query: submittedQuery, result: event.result });
          setQuery(submittedQuery);
          setSearchResult(event.result);
          if (event.entry) {
            knowledgeDetailCache.set(event.entry.id, event.entry);
            const summary = summarizeDetail(event.entry);
            setHistoryItems((current) => {
              const next = [summary, ...current.filter((item) => item.id !== summary.id)];
              const existing = knowledgeHistoryCache.get(projectId);
              knowledgeHistoryCache.set(projectId, { items: next, hasMore: existing?.hasMore ?? historyHasMore });
              return next;
            });
          }
        } else if (event.type === "error") {
          throw Object.assign(new Error(event.message), {
            friendly: {
              message: friendlyKnowledgeSearchError(event.message).message,
              retryable: event.retryable ?? true,
            } satisfies FriendlyKnowledgeError,
          });
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let newline = buffer.indexOf("\n");
        while (newline !== -1) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (line) handleEvent(line);
          newline = buffer.indexOf("\n");
        }
        if (done) break;
      }
      if (buffer.trim()) handleEvent(buffer);
      if (!completed && requestId === searchRequestRef.current) throw new Error("Knowledge search ended before the answer was complete.");
    } catch (error) {
      if (requestId !== searchRequestRef.current) return;
      if (!abortController.signal.aborted) {
        const explicitFriendly = error && typeof error === "object" && "friendly" in error
          ? (error as { friendly?: FriendlyKnowledgeError }).friendly
          : undefined;
        setSearchError(explicitFriendly ?? friendlyKnowledgeSearchError(error));
        setSearchResult((current) => current?.answer ? current : null);
      }
    } finally {
      if (requestId === searchRequestRef.current) {
        searchAbortRef.current = null;
        setIsSearching(false);
      }
    }
  }, [historyHasMore, isSearching, projectId, readyCount, selectTab]);

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(query);
  };

  const handleDeleteHistory = async (entry: KnowledgeQuerySummaryDTO) => {
    setDeletingEntryId(entry.id);
    try {
      await deleteKnowledgeHistoryEntry(projectId, entry.id);
      knowledgeDetailCache.delete(entry.id);
      setHistoryItems((current) => {
        const next = current.filter((item) => item.id !== entry.id);
        const existing = knowledgeHistoryCache.get(projectId);
        knowledgeHistoryCache.set(projectId, { items: next, hasMore: existing?.hasMore ?? historyHasMore });
        return next;
      });
      if (selectedHistoryId === entry.id) {
        selectHistoryEntry(null);
      }
      setEntryToDelete(null);
      toast.success("Question removed from History");
    } catch (error) {
      toast.error("Could not delete question", { description: errorDetail(error) });
    } finally {
      setDeletingEntryId(null);
    }
  };

  const add = async (filePath: string) => {
    setBusyPaths((current) => new Set(current).add(filePath));
    try {
      const result = await addFileToKnowledge(projectId, filePath);
      if (result.kind === "configuration_error") {
        toast.error("Could not add to Knowledge", { description: result.error });
      } else if (result.kind === "already_exists") {
        toast.info("Already in Knowledge", { description: `${result.document.displayName} is already in this project's Knowledge.` });
      } else {
        setDocuments((current) => {
          const next = [...current.filter((item) => item.id !== result.document.id), result.document].sort((a, b) => a.displayName.localeCompare(b.displayName));
          knowledgePanelCache.set(projectId, { documents: next, files });
          return next;
        });
        toast.success("Added to Knowledge", { description: `${result.document.displayName} is processing in the background.` });
      }
    } catch (error) {
      toast.error("Could not add to Knowledge", { description: errorDetail(error) });
    } finally {
      setBusyPaths((current) => { const next = new Set(current); next.delete(filePath); return next; });
    }
  };

  const remove = async (document: KnowledgeDocumentDTO) => {
    setBusyPaths((current) => new Set(current).add(document.filePath));
    try {
      await removeFileFromKnowledge(projectId, document.id);
      setDocuments((current) => {
        const next = current.filter((item) => item.id !== document.id);
        knowledgePanelCache.set(projectId, { documents: next, files });
        return next;
      });
      setDocumentToRemove(null);
      toast.success("File removed from Knowledge");
      window.dispatchEvent(new CustomEvent("beeblio:knowledge-changed"));
    } catch (error) {
      toast.error("Could not remove from Knowledge", { description: errorDetail(error) });
    } finally {
      setBusyPaths((current) => { const next = new Set(current); next.delete(document.filePath); return next; });
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const workspacePaths = getWorkspaceDragPaths(event.dataTransfer);
    if (workspacePaths.length) {
      const accepted = workspacePaths.filter(acceptsKnowledgeFile);
      const rejected = workspacePaths.find((candidate) => !acceptsKnowledgeFile(candidate));
      if (rejected) toast.error("Some files were skipped", { description: knowledgeRejectReason(rejected) });
      if (accepted.length) selectTab("knowledge");
      for (const candidate of accepted) void add(candidate);
      return;
    }
    const dropped = Array.from(event.dataTransfer.files);
    const accepted = dropped.filter((file) => acceptsKnowledgeFile(file.name) && file.size <= KNOWLEDGE_MAX_FILE_BYTES);
    if (accepted.length !== dropped.length) {
      const unsupported = dropped.find((file) => !acceptsKnowledgeFile(file.name));
      toast.error("Some files were skipped", {
        description: unsupported ? knowledgeRejectReason(unsupported.name) : "Knowledge files must be 100 MB or smaller.",
      });
    }
    if (accepted.length) selectTab("knowledge");
    for (const file of accepted) {
      const result = await uploadWorkspaceFile(projectId, REFERENCES_DIRECTORY, file);
      if (!result.success) {
        toast.error(`Could not upload ${file.name}`, { description: result.error });
        continue;
      }
      setFiles((current) => {
        const next = [...current.filter((item) => item.path !== result.file.path), result.file];
        knowledgePanelCache.set(projectId, { documents, files: next });
        return next;
      });
      void add(result.file.path);
    }
    if (accepted.length) window.dispatchEvent(new CustomEvent("beeblio:workspace-changed"));
  };

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
      onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setIsDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false); }}
      onDrop={(event) => void handleDrop(event)}
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2" role="tablist" aria-label="Knowledge views">
        {KNOWLEDGE_TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(id)}
              className={cn(
                "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active && "bg-accent text-accent-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {tab === "knowledge" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-3 border-b p-3">
            <div>
              <h2 className="text-sm font-semibold">Knowledge Base</h2>
              <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">Files content the agent can search in details.</p>
            </div>
            <form className="flex items-center gap-2" onSubmit={handleSearch}>
              <div className="relative min-w-0 flex-1">
                {isSearching ? (
                  <Loader2 className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
                ) : (
                  <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                )}
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Ask Knowledge…"
                  aria-label="Search Knowledge"
                  className="h-8 pl-7 text-xs md:text-xs"
                  disabled={loading || readyCount === 0}
                />
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="default"
                className="shrink-0 rounded-full"
                onClick={() => setPickerOpen(true)}
                aria-label="Add file to Knowledge"
                title="Add file to Knowledge"
              >
                <Plus />
              </Button>
            </form>
            {searchError ? (
              <div
                role="alert"
                className={cn(
                  "rounded-lg border p-2.5 text-xs leading-4",
                  searchError.retryable
                    ? "border-amber-500/30 bg-amber-500/8 text-foreground"
                    : "border-destructive/25 bg-destructive/8 text-foreground",
                )}
              >
                <div className="flex items-start gap-2">
                  {searchError.retryable ? (
                    <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] leading-4">{searchError.message}</p>
                    {searchError.retryable && readyCount > 0 && query.trim().length >= 2 ? (
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        className="mt-2 h-6 px-2 text-[11px]"
                        disabled={isSearching}
                        onClick={() => void runSearch(query)}
                      >
                        <RotateCcw className="size-3" />
                        Try again
                      </Button>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    className="-mt-0.5 -mr-0.5 shrink-0 text-muted-foreground hover:text-foreground"
                    onClick={() => setSearchError(undefined)}
                    aria-label="Dismiss error"
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {loading ? (
              <div className="flex h-28 items-center justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
            ) : searchResult ? (
              <KnowledgeSearchResults
                result={searchResult}
                files={files}
                onOpenFile={onOpenFile}
                backLabel="Knowledge Files"
                onBack={clearSearch}
                isSearching={isSearching}
                hasError={Boolean(searchError)}
              />
            ) : documents.length ? (
              <div className="space-y-1">
                {documents.map((document) => {
                  const file = files.find((item) => item.path === document.filePath);
                  const busy = busyPaths.has(document.filePath);
                  return (
                    <div key={document.id} className="group rounded-lg border border-transparent p-2 hover:border-border hover:bg-card">
                      <div className="flex items-start gap-2">
                        <button className="flex min-w-0 flex-1 items-start gap-2 text-left" disabled={!file} onClick={() => file && onOpenFile(file)}>
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-red-500/10 text-red-600"><FileText className="size-4" /></span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-medium">{document.displayName}</span>
                            <span className="block truncate text-[10px] text-muted-foreground">{document.filePath} · {bytes(document.sizeBytes)}</span>
                            {document.citationKey ? <span className="block truncate font-mono text-[10px] text-muted-foreground">[@{document.citationKey}]</span> : null}
                            <span className={cn("mt-1 block text-[10px]", document.status === "ready" ? "text-emerald-600" : document.status === "failed" ? "text-destructive" : "text-amber-600")}>
                              {document.status === "ready" ? "Ready" : document.status === "failed" ? document.error || "Processing failed" : document.status === "removing" ? "Removing…" : "Processing…"}
                            </span>
                          </span>
                        </button>
                        <Button size="icon-xs" variant="ghost" disabled={busy} onClick={() => setDocumentToRemove(document)} aria-label={`Remove ${document.displayName} from Knowledge`}>
                          {busy ? <Loader2 className="animate-spin" /> : <Trash2 />}
                        </Button>
                      </div>
                      {document.status === "failed" ? (
                        <Button size="xs" variant="ghost" className="mt-1 ml-9" disabled={busy} onClick={() => void add(document.filePath)}>
                          <RefreshCw />Retry
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-52 flex-col items-center justify-center px-5 text-center">
                <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-primary/8 text-primary"><BookMarked className="size-5" /></span>
                <p className="text-sm font-medium">No Knowledge files yet</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Add a workspace file so the agent can search it without attaching it to every chat.</p>
                <Button size="sm" className="mt-4" onClick={() => setPickerOpen(true)}>
                  <Plus />Add file
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {selectedHistoryId ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {detailLoading && !selectedDetail ? (
                <div className="space-y-3 p-1">
                  <div className="flex items-center justify-between gap-2">
                    <Button type="button" size="xs" variant="ghost" onClick={() => selectHistoryEntry(null)}>
                      <ArrowLeft />History
                    </Button>
                  </div>
                  {selectedSummary ? (
                    <div className="rounded-lg border bg-muted/40 p-2.5">
                      <p className="text-xs font-medium leading-4">{selectedSummary.query}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">{formatFullTimestamp(selectedSummary.createdAt)}</p>
                    </div>
                  ) : null}
                  <div className="flex h-24 items-center justify-center">
                    <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  </div>
                </div>
              ) : selectedDetail ? (
                <KnowledgeSearchResults
                  question={selectedDetail.query}
                  timestamp={selectedDetail.createdAt}
                  result={{ answer: selectedDetail.answer, citations: selectedDetail.citations }}
                  files={files}
                  onOpenFile={onOpenFile}
                  backLabel="History"
                  onBack={() => selectHistoryEntry(null)}
                  onReask={readyCount > 0 && !isSearching ? () => void runSearch(selectedDetail.query) : undefined}
                  onDelete={() => setEntryToDelete(selectedSummary ?? summarizeDetail(selectedDetail))}
                  isSearching={false}
                  hasError={false}
                />
              ) : (
                <div className="space-y-3 p-1">
                  <Button type="button" size="xs" variant="ghost" onClick={() => selectHistoryEntry(null)}>
                    <ArrowLeft />History
                  </Button>
                  <p className="px-2 text-xs text-muted-foreground">This saved question is no longer available.</p>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="border-b p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    value={historyFilter}
                    onChange={(event) => setHistoryFilter(event.target.value)}
                    placeholder="Filter Q&A History…"
                    aria-label="Filter Q&A History"
                    className="h-8 pl-8 text-xs md:text-xs"
                  />
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {historyLoading && historyItems.length === 0 ? (
                  <div className="space-y-2 p-1" role="status" aria-label="Loading Q&A history">
                    {[0, 1, 2].map((item) => (
                      <div key={item} className="h-16 animate-pulse rounded-lg bg-muted/70" />
                    ))}
                  </div>
                ) : historyItems.length === 0 ? (
                  <div className="flex h-52 flex-col items-center justify-center px-5 text-center">
                    <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-primary/8 text-primary"><History className="size-5" /></span>
                    <p className="text-sm font-medium">No saved questions yet</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Questions you ask in Knowledge Base are saved here with their answers and citations.</p>
                    <Button size="sm" variant="outline" className="mt-4" onClick={() => selectTab("knowledge")}>
                      <Search />Ask Knowledge Base
                    </Button>
                  </div>
                ) : filteredHistoryItems.length === 0 ? (
                  <p className="px-3 py-8 text-center text-xs text-muted-foreground">
                    No questions match &ldquo;{historyFilter.trim()}&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {filteredHistoryItems.map((item) => (
                      <div
                        key={item.id}
                        className="group relative flex items-start gap-1 rounded-lg border border-transparent p-2 transition-colors hover:border-border hover:bg-card"
                      >
                        <button
                          type="button"
                          onClick={() => selectHistoryEntry(item.id)}
                          className="min-w-0 flex-1 text-left focus-visible:outline-none"
                        >
                          <p className="line-clamp-2 text-xs font-medium leading-4 text-foreground">{item.query}</p>
                          {item.answerPreview ? (
                            <div className="mt-1 line-clamp-2 break-words text-[11px] leading-4 text-muted-foreground">
                              <MessageResponse
                                allowedElements={["p", "strong", "em", "del", "code", "br"]}
                                unwrapDisallowed
                                skipHtml
                                controls={false}
                                plugins={{}}
                              >
                                {item.answerPreview}
                              </MessageResponse>
                            </div>
                          ) : null}
                          <p className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                            <span title={formatFullTimestamp(item.createdAt)}>{formatRelativeTime(item.createdAt)}</span>
                            {item.citationCount > 0 ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.citationCount} {item.citationCount === 1 ? "source" : "sources"}</span>
                              </>
                            ) : null}
                          </p>
                        </button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          className="shrink-0 text-muted-foreground opacity-100 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                          disabled={deletingEntryId === item.id}
                          onClick={() => setEntryToDelete(item)}
                          aria-label={`Delete saved question: ${item.query}`}
                        >
                          {deletingEntryId === item.id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                        </Button>
                      </div>
                    ))}
                    {historyHasMore && !historyFilter.trim() ? (
                      <div className="pt-2 text-center">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={historyLoadingMore}
                          onClick={() => void loadMoreHistory()}
                        >
                          {historyLoadingMore ? <Loader2 className="animate-spin" /> : null}
                          Load older questions
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <Dialog open={pickerOpen} onOpenChange={(open) => { setPickerOpen(open); if (!open) setPickerQuery(""); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add to Knowledge</DialogTitle>
            <DialogDescription>Select supported workspace files up to 100 MB. Added files process in the background.</DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Search workspace files…" aria-label="Search workspace files" className="pl-8" />
          </div>
          <div className="max-h-80 overflow-y-auto rounded-lg border p-1">
            {filteredAvailableFiles.length ? filteredAvailableFiles.map((file) => {
              const existing = documents.find((item) => item.filePath === file.path);
              const busy = busyPaths.has(file.path);
              return (
                <button
                  key={file.path}
                  disabled={busy || file.size > KNOWLEDGE_MAX_FILE_BYTES}
                  className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-muted disabled:opacity-45"
                  onClick={() => void add(file.path)}
                >
                  <FileText className="size-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{file.name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{file.path} · {bytes(file.size)}</span>
                  </span>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : existing ? <span className="text-[10px] text-muted-foreground">{existing.status === "ready" ? "Added" : existing.status}</span> : <Plus className="size-4" />}
                </button>
              );
            }) : (
              <p className="p-6 text-center text-xs text-muted-foreground">
                {availableFiles.length ? "No files match your search." : "No supported workspace files are available."}
              </p>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">You can also drag workspace files here, or drop files from your computer to upload them into References and add them.</p>
          <DialogFooter><Button variant="outline" onClick={() => { setPickerOpen(false); setPickerQuery(""); }}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={documentToRemove !== null} onOpenChange={(open) => { if (!open && !busyPaths.has(documentToRemove?.filePath ?? "")) setDocumentToRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from Knowledge?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove <span className="font-medium text-foreground">{documentToRemove?.displayName}</span> from Knowledge? The file will remain in your project folder.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={documentToRemove ? busyPaths.has(documentToRemove.filePath) : false}>Cancel</AlertDialogCancel>
            <Button variant="destructive" disabled={!documentToRemove || busyPaths.has(documentToRemove.filePath)} onClick={() => { if (documentToRemove) void remove(documentToRemove); }}>
              {documentToRemove && busyPaths.has(documentToRemove.filePath) ? <Loader2 className="animate-spin" /> : null}Remove from Knowledge
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={entryToDelete !== null} onOpenChange={(open) => { if (!open && !deletingEntryId) setEntryToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete saved Q&amp;A?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove <span className="font-medium text-foreground">&ldquo;{entryToDelete?.query}&rdquo;</span> from Knowledge History? This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingEntryId !== null}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={!entryToDelete || deletingEntryId !== null}
              onClick={() => { if (entryToDelete) void handleDeleteHistory(entryToDelete); }}
            >
              {deletingEntryId !== null ? <Loader2 className="animate-spin" /> : null}Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isDragging ? (
        <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/90 text-center shadow-lg">
          <div>
            <BookMarked className="mx-auto mb-2 size-6 text-primary" />
            <p className="text-sm font-medium">Add to Knowledge</p>
            <p className="mt-1 text-xs text-muted-foreground">Drop supported files here</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function KnowledgeSearchResults({
  question,
  timestamp,
  result,
  files,
  onOpenFile,
  backLabel,
  onBack,
  onReask,
  onDelete,
  isSearching,
  hasError,
}: {
  question?: string;
  timestamp?: string;
  result: KnowledgeSearchResult;
  files: FileEntry[];
  onOpenFile: (file: FileEntry, pinned?: boolean) => void;
  backLabel: string;
  onBack: () => void;
  onReask?: () => void;
  onDelete?: () => void;
  isSearching: boolean;
  hasError: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result.answer) return;
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch {
      toast.error("Could not copy answer");
    }
  };

  return (
    <div className="space-y-3 p-1">
      <div className="flex items-center justify-between gap-1">
        <Button type="button" size="xs" variant="ghost" onClick={onBack}>
          <ArrowLeft />{backLabel}
        </Button>
        <div className="flex items-center gap-0.5">
          {result.answer && !isSearching ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={() => void handleCopy()}
              aria-label="Copy answer"
              title="Copy answer"
            >
              {copied ? <Check className="text-emerald-600" /> : <Copy />}
            </Button>
          ) : null}
          {onReask ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={onReask}
              aria-label="Re-ask this question"
              title="Re-ask against current Knowledge files"
            >
              <RotateCcw />
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              onClick={onDelete}
              aria-label="Delete saved question"
              title="Delete saved question"
            >
              <Trash2 />
            </Button>
          ) : null}
        </div>
      </div>

      {question ? (
        <div className="rounded-lg border bg-muted/40 p-2.5">
          <p className="text-xs font-medium leading-4 text-foreground">{question}</p>
          {timestamp ? (
            <p className="mt-1 text-[10px] text-muted-foreground" title={formatFullTimestamp(timestamp)}>
              {formatFullTimestamp(timestamp)}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-xl border bg-card p-3 text-xs leading-5">
        {result.answer ? <MessageResponse className="knowledge-answer-markdown text-xs leading-5">{result.answer}</MessageResponse> : null}
        {isSearching ? (
          <div className={cn("flex items-center gap-1.5 text-[11px] text-muted-foreground", result.answer && "mt-2")} role="status">
            <Loader2 className="size-3 animate-spin" />
            {result.answer ? "Still generating…" : "Searching your files…"}
          </div>
        ) : null}
      </div>

      {result.citations.length ? (
        <div>
          <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sources</p>
          <div className="space-y-1.5">
            {result.citations.map((citation, index) => {
              const normalizedPath = citation.filePath.replace(/^\/workspace\//, "");
              const file = files.find((candidate) => candidate.path === normalizedPath || candidate.path === citation.filePath);
              const key = `${citation.filePath}:${citation.pageNumber ?? ""}:${index}`;
              if (!citation.excerpt) {
                return (
                  <button
                    type="button"
                    key={key}
                    disabled={!file}
                    onClick={() => file && onOpenFile(file)}
                    className="w-full rounded-lg border bg-card p-2.5 text-left transition-colors hover:bg-muted/55 disabled:cursor-default disabled:opacity-65"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="size-3.5 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">{citation.fileName}</span>
                      {citation.citationKey ? <span className="shrink-0 font-mono text-[10px] text-muted-foreground">[@{citation.citationKey}]</span> : null}
                      {citation.pageNumber ? <span className="shrink-0 text-[10px] text-muted-foreground">p. {citation.pageNumber}</span> : null}
                      {file ? <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" /> : null}
                    </span>
                  </button>
                );
              }
              return (
                <Collapsible key={key} className="rounded-lg border bg-card">
                  <div className="flex items-center">
                    <CollapsibleTrigger className="group flex min-w-0 flex-1 items-center gap-2 rounded-lg p-2.5 text-left transition-colors hover:bg-muted/55">
                      <FileText className="size-3.5 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">{citation.fileName}</span>
                      {citation.citationKey ? <span className="shrink-0 font-mono text-[10px] text-muted-foreground">[@{citation.citationKey}]</span> : null}
                      {citation.pageNumber ? <span className="shrink-0 text-[10px] text-muted-foreground">p. {citation.pageNumber}</span> : null}
                      <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                    </CollapsibleTrigger>
                    {file ? (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="mr-1.5 shrink-0 text-muted-foreground hover:text-foreground"
                        onClick={() => onOpenFile(file)}
                        aria-label={`Open ${citation.fileName}`}
                        title={`Open ${citation.fileName}`}
                      >
                        <ArrowUpRight className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  <CollapsibleContent>
                    <div className="px-2.5 pb-2.5">
                      <div className="border-l-2 border-primary/20 pl-2 text-[10px] leading-4 text-muted-foreground">
                        <MessageResponse className="knowledge-answer-markdown knowledge-source-markdown text-[10px] leading-4">
                          {citation.excerpt}
                        </MessageResponse>
                      </div>
                      {file ? (
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          className="mt-1.5 h-6 px-1.5 text-[11px] text-primary"
                          onClick={() => onOpenFile(file)}
                        >
                          <ArrowUpRight className="size-3" />
                          Open file
                        </Button>
                      ) : (
                        <p className="mt-1.5 text-[10px] text-muted-foreground">File is no longer in workspace.</p>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </div>
        </div>
      ) : !isSearching && !hasError ? (
        <p className="px-2 text-[11px] text-muted-foreground">No source passages were returned for this answer.</p>
      ) : null}
    </div>
  );
}
