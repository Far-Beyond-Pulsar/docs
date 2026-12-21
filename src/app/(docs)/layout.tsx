import DocsReadingLayout from "@/components/DocsReadingLayout";
import { getNavigationTree } from "@/utils/docs";

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const structure = await getNavigationTree();
  return <DocsReadingLayout navigation={structure.navigation || []}>{children}</DocsReadingLayout>;
}
