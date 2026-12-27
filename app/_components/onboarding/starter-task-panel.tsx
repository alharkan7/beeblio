"use client";

import { useRef, useState } from "react";
import { FileCheck2, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DATASET_FILE_ACCEPT,
  FIRST_TASK_PROMPTS,
  STARTER_FILE_ACCEPT,
  isDatasetFile,
  isStarterFile,
  type SuggestedPrompt,
} from "@/lib/onboarding-starters";
import { cn } from "@/lib/utils";

export function StarterTaskPanel({
  suggestedPrompts = FIRST_TASK_PROMPTS,
  disabled,
  uploading,
  hasDataset,
  readyFileName,
  onChooseTask,
  onRunReadyTask,
  onUploadFiles,
}: {
  suggestedPrompts?: readonly SuggestedPrompt[];
  disabled: boolean;
  uploading: boolean;
  hasDataset: boolean;
  readyFileName?: string;
  onChooseTask: (task: SuggestedPrompt) => void;
  onRunReadyTask: () => void;
  onUploadFiles: (files: File[], prompt?: string) => Promise<void>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const datasetInput = useRef<HTMLInputElement>(null);
  const datasetPrompt = useRef<string>(undefined);
  const [dragging, setDragging] = useState(false);
  const unavailable = disabled || uploading;

  const takeFiles = (list: FileList | null, filter = isStarterFile, prompt?: string) => {
    if (unavailable || !list?.length) return;
    const picked = Array.from(list);
    const files = picked.filter((file) => filter(file.name));
    if (files.length < picked.length) {
      toast.error(files.length ? "Some files were skipped" : "Choose a supported file", {
        description: `Supported formats are ${(filter === isDatasetFile ? DATASET_FILE_ACCEPT : STARTER_FILE_ACCEPT).split(",").join(", ")}.`,
      });
    }
    if (files.length) void onUploadFiles(files, prompt);
  };

  return (
    <div className="my-auto flex w-full max-w-xl flex-col gap-4">
      <h2 className="text-sm font-medium">Start your first task</h2>
      <div
        className={cn(
          "rounded-xl border border-dashed px-4 py-4 transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-primary/25 bg-card/70",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = unavailable ? "none" : "copy";
          if (!unavailable) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          takeFiles(event.dataTransfer.files);
        }}
      >
        <div className="mx-auto mb-2 flex size-8 items-center justify-center rounded-lg border text-primary">
          {uploading ? <Loader2 aria-hidden className="size-4 animate-spin" /> :
            readyFileName ? <FileCheck2 aria-hidden className="size-4" /> : <FileUp aria-hidden className="size-4" />}
        </div>
        <p className="break-words text-xs text-muted-foreground" aria-live="polite">
          {uploading ? "Adding files…" : readyFileName ? `${readyFileName} is ready. You can edit the instruction below.` :
            "Drop a dataset, PDF, or Word document to fill in a first instruction."}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {readyFileName && !uploading ? (
            <Button type="button" size="sm" disabled={unavailable} onClick={onRunReadyTask}>Run First Task</Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" disabled={unavailable} onClick={() => fileInput.current?.click()}>
            {readyFileName ? "Add another file" : "Choose a file"}
          </Button>
        </div>
        <input ref={fileInput} type="file" accept={STARTER_FILE_ACCEPT} className="hidden" multiple onChange={(event) => {
          takeFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }} />
        <input ref={datasetInput} type="file" accept={DATASET_FILE_ACCEPT} className="hidden" onChange={(event) => {
          takeFiles(event.currentTarget.files, isDatasetFile, datasetPrompt.current);
          event.currentTarget.value = "";
        }} />
      </div>
      <div className="flex flex-wrap justify-center gap-2" aria-label="Starter tasks">
        {suggestedPrompts.map((task) => (
          <Button
            key={task.prompt}
            type="button"
            size="sm"
            variant="outline"
            className="h-auto min-h-8 whitespace-normal rounded-full px-3 py-1.5 text-left text-xs"
            disabled={unavailable}
            onClick={() => {
              if (task.needs === "dataset" && !hasDataset) {
                datasetPrompt.current = task.prompt;
                datasetInput.current?.click();
                return;
              }
              onChooseTask(task);
            }}
          >
            {task.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
