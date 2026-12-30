"use client";

import {
  AtKey,
  AddSelectionDemo,
  AddSelectionKeys,
  InlineSearchDemo,
  QuickOpenDemo,
  QuickOpenKeys,
} from "@/app/_components/illustrations/shortcut-demos";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// The rail's Shortcuts item teaches the workspace shortcuts.
// The keycaps and looping miniatures come from shortcut-demos.tsx, shared
// with the marketing page's "Everywhere" section; the animation timeline
// lives in globals.css (.beeblio-sc-*).
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-6 p-6 sm:max-w-5xl sm:p-8" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="app-modal-heading">Keyboard Shortcuts</DialogTitle>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-3">
          <section className="flex flex-col gap-4 border-t pt-4">
            <div className="flex flex-col items-start gap-2.5">
              <QuickOpenKeys />
              <div className="min-w-0">
                <h3 className="app-panel-title">Quick Open</h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  Search workspace files, your reference library, or online literature from anywhere.
                </p>
              </div>
            </div>
            <QuickOpenDemo className="mt-auto" />
          </section>

          <section className="flex flex-col gap-4 border-t pt-4">
            <div className="flex flex-col items-start gap-2.5">
              <AtKey />
              <div className="min-w-0">
                <h3 className="app-panel-title">Inline Search &amp; Cite</h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  Type @ in a document to search for and insert literature, library citations, and files.
                </p>
              </div>
            </div>
            <InlineSearchDemo className="mt-auto" />
          </section>

          <section className="flex flex-col gap-4 border-t pt-4">
            <div className="flex flex-col items-start gap-2.5">
              <AddSelectionKeys />
              <div className="min-w-0">
                <h3 className="app-panel-title">Add Selection to Chat</h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  Select a passage in a document, then attach it as context in the agent chat.
                </p>
              </div>
            </div>
            <AddSelectionDemo className="mt-auto" />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
