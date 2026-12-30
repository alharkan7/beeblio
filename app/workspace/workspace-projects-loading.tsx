import { LoaderCircle } from "lucide-react";

export function WorkspaceProjectsLoading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading your projects">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <h1 className="app-h1">Workspace</h1>
        <p className="flex h-11 items-center gap-2 text-[15px] text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />
          Loading your projects…
        </p>
      </div>

      <div className="mt-12 animate-pulse sm:mt-14" aria-hidden="true">
        <div className="h-6 w-36 rounded-full bg-primary/10" />
        <div className="mt-6 grid gap-x-14 gap-y-6 lg:grid-cols-2">
          <div className="min-h-64 rounded-3xl bg-primary/15" />
          <SkeletonRows className="max-lg:hidden" />
        </div>
        <div className="mb-6 mt-16 h-6 w-28 rounded-full bg-primary/10" />
        <SkeletonRows />
      </div>
    </div>
  );
}

function SkeletonRows({ className }: { className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="border-t py-5">
          <div className="h-4 w-1/2 rounded-full bg-muted" />
          <div className="mt-2.5 h-3 w-1/4 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}
