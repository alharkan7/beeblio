"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CreateProjectForm } from "./create-project-form";
import { ProjectCardMenu } from "./project-card-menu";
import { cn } from "@/lib/utils";

interface WorkspaceProject {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  updatedAt: Date;
  activeSessionCount: number;
}

interface RecentSession {
  id: string;
  title: string | null;
  lastActiveAt: Date;
  projectName: string;
  projectSlug: string;
}

function formatActivityDate(value: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: new Date(value).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(new Date(value));
}

function ProjectDescription({ project }: { project: WorkspaceProject }) {
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    const sync = () => setIsTruncated(el.scrollHeight > el.clientHeight);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
    // Re-observe after isTruncated flips, since the <p> remounts inside the tooltip trigger.
  }, [project.description, isTruncated]);

  const description = (
    <p
      ref={descriptionRef}
      className="mt-1.5 line-clamp-2 break-words max-w-2xl text-[15px] leading-6 text-muted-foreground"
    >
      {project.description}
    </p>
  );

  if (!isTruncated) return description;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* The project row link already owns focus; this trigger only needs
            hover, so it reuses the href and skips an extra tab stop. */}
        <Link
          href={`/${project.slug}`}
          tabIndex={-1}
          className="pointer-events-auto block w-fit"
        >
          {description}
        </Link>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{project.description}</TooltipContent>
    </Tooltip>
  );
}

/** The project worked on last: the one with the newest task, or a project created or edited since. */
function latestProjectOf(projects: WorkspaceProject[], sessions: RecentSession[]) {
  const [session] = sessions;
  const [edited] = projects;
  const active = session && projects.find((project) => project.slug === session.projectSlug);
  if (!active) return edited ? { project: edited, activeAt: edited.updatedAt } : undefined;
  return new Date(edited.updatedAt) > new Date(session.lastActiveAt)
    ? { project: edited, activeAt: edited.updatedAt }
    : { project: active, activeAt: session.lastActiveAt };
}

/** One click back into the latest project, which opens on a new chat. */
function LatestProjectPanel({ project, activeAt }: { project: WorkspaceProject; activeAt: Date }) {
  return (
    <Link href={`/${project.slug}`} className="app-inverse group flex min-h-60 min-w-0 flex-1 flex-col rounded-3xl p-7 sm:min-h-72 sm:p-9">
      <span className="flex items-baseline justify-between gap-6 text-[15px] tabular-nums text-muted-foreground">
        <span>{project.activeSessionCount} {project.activeSessionCount === 1 ? "task" : "tasks"}</span>
        <span className="shrink-0" suppressHydrationWarning>{formatActivityDate(activeAt)}</span>
      </span>
      <span className="mt-auto block pt-10">
        <span className="line-clamp-3 break-words text-pretty text-[1.75rem] font-medium leading-[1.15] tracking-[-0.025em] sm:text-4xl sm:leading-[1.12]">
          {project.name}
        </span>
        {project.description ? (
          <span className="mt-3 line-clamp-2 max-w-lg text-[15px] leading-6 text-muted-foreground">{project.description}</span>
        ) : null}
      </span>
      <span className="mt-7 inline-flex h-11 w-fit items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground">
        Open Project
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
      </span>
    </Link>
  );
}

function TaskRow({ session, className }: { session: RecentSession; className?: string }) {
  return (
    <li className={cn("border-t", className)}>
      <Link href={`/${session.projectSlug}/${session.id}`} className="group flex items-baseline justify-between gap-6 py-4">
        <span className="min-w-0">
          <span className="block truncate text-base font-medium leading-6 transition-colors group-hover:text-primary">
            {session.title || "Untitled conversation"}
          </span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{session.projectName}</span>
        </span>
        <span className="shrink-0 text-sm text-muted-foreground" suppressHydrationWarning>{formatActivityDate(session.lastActiveAt)}</span>
      </Link>
    </li>
  );
}

/** Phones start with a short task list so projects stay within reach. */
const mobileTaskRows = 2;

export function ProjectsDashboardClient({
  initialProjects,
  recentSessions,
}: {
  initialProjects: WorkspaceProject[];
  recentSessions: RecentSession[];
}) {
  const [query, setQuery] = useState("");
  const [recentTasksOpen, setRecentTasksOpen] = useState(false);

  const lowerQ = query.trim().toLowerCase();
  const filteredProjects = initialProjects.filter(p => 
    p.name.toLowerCase().includes(lowerQ) ||
    (p.description?.toLowerCase().includes(lowerQ))
  );

  const filteredSessions = recentSessions.filter(s =>
    (s.title || "Untitled conversation").toLowerCase().includes(lowerQ) ||
    s.projectName.toLowerCase().includes(lowerQ)
  );

  // Searching is about the matches, so the latest-project panel steps aside.
  const latest = lowerQ ? undefined : latestProjectOf(initialProjects, recentSessions);

  return (
    <>
      <section className="mb-12 flex flex-col gap-6 sm:mb-14 md:flex-row md:items-end md:justify-between">
        <h1 className="app-h1">Workspace</h1>

        <div className="flex w-full items-center gap-2 md:w-auto">
          <div data-tour="project-search" className="group/search relative min-w-0 flex-1 md:w-72 lg:w-80">
            <Search className="absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-primary" />
            <Input
              type="search"
              placeholder="Search Projects"
              aria-label="Search projects and recent tasks"
              className="h-11 rounded-full bg-card pl-11 shadow-none md:text-[15px]"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div data-tour="create-project"><CreateProjectForm /></div>
        </div>
      </section>

      {latest || filteredSessions.length > 0 ? (
        <div className={cn("mb-16 grid gap-x-14 gap-y-12 sm:mb-20", latest && filteredSessions.length > 0 && "lg:grid-cols-2")}>
          {latest ? (
            <section className="flex min-w-0 flex-col" aria-labelledby="latest-project-heading">
              <h2 id="latest-project-heading" className="app-h2 mb-5">Latest Project</h2>
              <LatestProjectPanel {...latest} />
            </section>
          ) : null}
          {filteredSessions.length > 0 ? (
            <section data-tour="recent-tasks" className="min-w-0" aria-labelledby="recent-work-heading">
              <h2 id="recent-work-heading" className="app-h2 mb-5">Recent Tasks</h2>
              <ul id="recent-tasks-list" className="border-b">
                {filteredSessions.map((session, index) => (
                  <TaskRow
                    key={session.id}
                    session={session}
                    className={index >= mobileTaskRows && !recentTasksOpen && !lowerQ ? "max-sm:hidden" : undefined}
                  />
                ))}
              </ul>
              {filteredSessions.length > mobileTaskRows && !lowerQ ? (
                <button
                  type="button"
                  onClick={() => setRecentTasksOpen((value) => !value)}
                  aria-expanded={recentTasksOpen}
                  aria-controls="recent-tasks-list"
                  className="flex h-12 w-full items-center justify-between text-[15px] font-medium text-primary sm:hidden"
                >
                  {recentTasksOpen ? "Show Fewer Tasks" : "Show More Tasks"}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn("size-4 transition-transform duration-200", recentTasksOpen && "rotate-180")}
                  />
                </button>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}

      {initialProjects.length > 0 && (
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="app-h2">Projects</h2>
          <span className="text-sm tabular-nums text-muted-foreground">
            {filteredProjects.length} {filteredProjects.length === 1 ? "Project" : "Projects"}
          </span>
        </div>
      )}

      {filteredProjects.length === 0 ? (
        <div className="app-tint flex min-h-64 flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <h3 className="text-xl font-medium tracking-[-0.02em]">{lowerQ ? "No Projects Match" : "No Projects Yet"}</h3>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-muted-foreground">
            {lowerQ
              ? filteredSessions.length > 0
                ? "Matching tasks are listed above."
                : `Nothing found for “${query.trim()}”.`
              : "Create your first research project to get started."}
          </p>
          <div className="mt-6">
            {lowerQ
              ? <Button type="button" variant="outline" onClick={() => setQuery("")}>Clear Search</Button>
              : <CreateProjectForm />}
          </div>
        </div>
      ) : (
        <ul className="border-b">
          {filteredProjects.map((project, index) => (
            <li
              data-tour={index === 0 ? "project-card" : undefined}
              key={project.id}
              className="group relative flex items-start gap-4 border-t py-6 sm:py-7 md:items-center"
            >
              <Link
                href={`/${project.slug}`}
                aria-label={`Open ${project.name} workspace`}
                className="absolute inset-0 z-0"
              />
              <div className="pointer-events-none relative z-[1] flex min-w-0 flex-1 flex-col gap-3 md:flex-row md:items-center md:gap-10">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-3">
                    <h3 className="line-clamp-2 min-w-0 break-words text-xl font-medium leading-snug tracking-[-0.02em] transition-colors group-hover:text-primary">
                      {project.name}
                    </h3>
                  </div>
                  {project.description && <ProjectDescription project={project} />}
                </div>
                <div className="flex shrink-0 gap-x-5 text-sm tabular-nums text-muted-foreground md:gap-x-0">
                  <span className="md:w-24">
                    {project.activeSessionCount} {project.activeSessionCount === 1 ? "task" : "tasks"}
                  </span>
                  <span className="md:w-36 md:text-right" suppressHydrationWarning>Updated {formatActivityDate(project.updatedAt)}</span>
                </div>
              </div>
              <div className="relative z-10 max-md:-mt-1.5">
                <ProjectCardMenu project={{ id: project.id, name: project.name, description: project.description }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
