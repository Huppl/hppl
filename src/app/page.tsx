import { ProjectsProvider } from "@/lib/projects-store";
import { SiteContentProvider } from "@/lib/site-store";
import { HashScrollManager } from "@/components/HashScrollManager";
import { Hud } from "@/components/Hud";
import { Hero } from "@/components/Hero";
import { Works } from "@/components/Works";
import { Laboratory } from "@/components/Laboratory";
import { Contact } from "@/components/Contact";

export default function Home() {
  return (
    <ProjectsProvider>
      <SiteContentProvider>
        <HashScrollManager />
        <Hud />
        <main id="main-content">
          <Hero />
          <Works />
          <Laboratory />
          <Contact />
        </main>
      </SiteContentProvider>
    </ProjectsProvider>
  );
}
