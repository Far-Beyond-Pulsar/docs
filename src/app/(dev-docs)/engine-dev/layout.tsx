import DocsReadingLayout from "@/components/DocsReadingLayout";
import { getNavigationTree } from "@/utils/docs";
import { isDevDoc } from "@/utils/audience";
import { drawIcons } from "@/utils/nav-icons";

export default async function EngineDevLayout({ children }: { children: React.ReactNode }) {
  const structure = await getNavigationTree();
  const sections = (structure.navigation || []).filter((section: any) => isDevDoc(section.slug));
  return (
    <DocsReadingLayout navigation={drawIcons(sections || [], "FileText")} dev>
      {children}
    </DocsReadingLayout>
  );
}
