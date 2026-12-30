import { getWorkspaceDashboardData } from "../actions";
import { UserMenu } from "../_components/user-menu";
import { ProjectsDashboardClient } from "../_components/projects-dashboard-client";
import { AppPage } from "../_components/app-page";
import { requireUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ProjectsDashboard() {
  const user = await requireUser();
  const { projects, recentSessions } = await getWorkspaceDashboardData();

  return (
    <AppPage
      actions={
        <UserMenu
          user={{ name: user.name, email: user.email, image: user.image }}
          hasProjects={projects.length > 0}
        />
      }
    >
      <ProjectsDashboardClient initialProjects={projects} recentSessions={recentSessions} />
    </AppPage>
  );
}
