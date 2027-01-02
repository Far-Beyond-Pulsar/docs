import DocsReadingLayout from "@/components/DocsReadingLayout";
import { getNavigationTree } from "@/utils/docs";
import { drawIcons } from "@/utils/nav-icons";

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const structure = await getNavigationTree();
  return (
    <DocsReadingLayout navigation={drawIcons(structure.navigation || [], "FileText")}>
      {children}
    </DocsReadingLayout>
  );
}
