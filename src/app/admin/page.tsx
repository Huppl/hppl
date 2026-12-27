"use client";

import { AdminPanel } from "@/components/AdminPanel";
import { Hud } from "@/components/Hud";
import { ProjectsProvider } from "@/lib/projects-store";
import { SiteContentProvider } from "@/lib/site-store";

export default function AdminPage() {
  return (
    <ProjectsProvider>
      <SiteContentProvider>
        <Hud />
        <main id="main-content" className="studio-main">
          <AdminPanel />
        </main>
      </SiteContentProvider>
    </ProjectsProvider>
  );
}
