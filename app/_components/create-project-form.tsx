"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export function CreateProjectForm({ customTrigger }: { customTrigger?: React.ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [selectingFolder, setSelectingFolder] = useState(false);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [folderPath, setFolderPath] = useState("");
  const [error, setError] = useState<string | null>(null);

  function closeForm() {
    setOpen(false);
    setError(null);
    setName("");
    setFolderPath("");
  }

  function applySelectedFolder(selected: string) {
    setFolderPath(selected);
    if (!name.trim()) {
      const folderName = selected.split(/[/\\]/).filter(Boolean).pop();
      if (folderName) setName(folderName);
    }
  }

  async function chooseFolder() {
    setSelectingFolder(true);
    setError(null);
    try {
      if (window.beeblioDesktop) {
        const selected = await window.beeblioDesktop.selectFolder();
        if (selected) applySelectedFolder(selected);
        return;
      }
      const response = await fetch("/api/projects/select-folder", { method: "POST" });
      const result = await response.json();
      if (response.ok && typeof result.folderPath === "string") {
        applySelectedFolder(result.folderPath);
      } else if (result.error && response.status !== 400) {
        setError(result.error);
      }
    } catch {
      setError("Could not open the folder picker. Enter the folder path and try again.");
    } finally {
      setSelectingFolder(false);
    }
  }

  const nameRef = useRef<HTMLInputElement>(null);

  // Fields are disabled while saving, which drops focus; give it back on failure.
  useEffect(() => {
    if (error && !loading && !selectingFolder) nameRef.current?.focus();
  }, [error, loading, selectingFolder]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData(e.currentTarget);
      const name = formData.get("name") as string;
      const description = formData.get("description") as string;
      const folderPath = formData.get("folderPath") as string;
      
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, folderPath }),
      });
      
      const result = await res.json();
      
      if (res.ok && result.success && result.destinationUrl) {
        try {
          window.localStorage.setItem("beeblio:workspace-rail-expanded", "false");
        } catch {
          // Navigation still works when browser storage is unavailable.
        }
        closeForm();
        router.push(result.destinationUrl);
      } else {
        setError(result.error || "Could not link the project folder.");
      }
    } catch (e) {
      console.error(e);
      setError("Could not link the project folder. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (nextOpen) setOpen(true);
      else if (!loading && !selectingFolder) closeForm();
    }}>
      <DialogTrigger asChild>
        {customTrigger ? customTrigger : (
          <Button className="h-11 shrink-0 whitespace-nowrap px-5">
            <Plus className="h-4 w-4" />
            <span><span className="max-sm:sr-only">New </span>Project</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 sm:max-w-[460px] sm:p-8">
        <DialogHeader>
          <DialogTitle className="text-xl">Link Project Folder</DialogTitle>
          <DialogDescription>Your project files stay in the folder you choose.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="name" className="text-sm font-medium">
              Project Name
            </label>
            <Input
              ref={nameRef}
              id="name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Urban heat and public health"
              required
              disabled={loading || selectingFolder}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="folderPath" className="text-sm font-medium">Project folder</label>
            <div className="flex gap-2">
              <Input
                id="folderPath"
                name="folderPath"
                value={folderPath}
                onChange={(event) => setFolderPath(event.target.value)}
                placeholder="/absolute/path/to/folder"
                required
                disabled={loading || selectingFolder}
              />
              <Button
                type="button"
                variant="outline"
                onClick={chooseFolder}
                disabled={loading || selectingFolder}
              >
                {selectingFolder ? <Loader2 className="h-4 w-4 animate-spin" /> : "Browse"}
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="description" className="text-sm font-medium">
              Research Focus <span className="font-normal text-muted-foreground">(Optional)</span>
            </label>
            <Textarea
              id="description"
              name="description"
              placeholder="What question, topic, or outcome is guiding this work?"
              className="resize-none"
              rows={3}
              disabled={loading || selectingFolder}
            />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={closeForm} disabled={loading || selectingFolder}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || selectingFolder}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Link Folder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
