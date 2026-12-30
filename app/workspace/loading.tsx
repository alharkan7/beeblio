import { AppPage } from "../_components/app-page";
import { WorkspaceProjectsLoading } from "./workspace-projects-loading";

export default function WorkspaceLoading() {
  return (
    <AppPage actions={<div className="h-9 w-32 animate-pulse rounded-full bg-card/60" />}>
      <WorkspaceProjectsLoading />
    </AppPage>
  );
}
