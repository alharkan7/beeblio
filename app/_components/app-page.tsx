import type { ReactNode } from "react";
import { Brand } from "./brand";

/** Dashboard shell with room for the workspace menu. */
export function AppPage({ actions, children }: { actions: ReactNode; children: ReactNode }) {
  return (
    <div className="app-ui min-h-screen text-foreground">
      <header className="mx-auto flex h-[72px] max-w-[80rem] items-center justify-between px-5 sm:px-8">
        <Brand href="/workspace" />
        {actions}
      </header>
      <main className="mx-auto max-w-[80rem] px-5 pb-24 pt-10 sm:px-8 sm:pb-32 sm:pt-16">{children}</main>
    </div>
  );
}
