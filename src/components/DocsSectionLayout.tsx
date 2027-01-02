import DocsReadingLayout from "@/components/DocsReadingLayout";
import { getNavigationTree } from "@/utils/docs";
import { isDevDoc } from "@/utils/audience";
import { drawIcons } from "@/utils/nav-icons";

export default async function DocsSectionLayout({
  children,
  dev,
}: {
  children: React.ReactNode;
  dev: boolean;
}) {
  const structure = await getNavigationTree();
  const sections = (structure.navigation || []).filter(
    (section: any) => isDevDoc(section.slug) === dev,
  );
  return (
    <DocsReadingLayout navigation={drawIcons(sections || [], "FileText")} dev={dev}>
      {children}
    </DocsReadingLayout>
  );
}
