import DocsSidebar from "@/components/DocsSidebar";
import BackToTop from "@/components/BackToTop";
import AccessibilityPanel from "@/components/AccessibilityPanel";
import SidebarResize from "@/components/SidebarResize";
import MobileDocsMenu from "@/components/MobileDocsMenu";

export default function DocsReadingLayout({
  children,
  navigation,
  dev = false,
}: {
  children: React.ReactNode;
  navigation: any[];
  dev?: boolean;
}) {
  return (
    <div className="docs-layout">
      <MobileDocsMenu />
      <div className="docs-reading-grid overflow-hidden overscroll-none min-w-0">
        <aside className="docs-sidebar-panel border-r border-divider bg-background">
          <DocsSidebar navigation={navigation} dev={dev} />
        </aside>

        <SidebarResize />

        {children}
      </div>

      <BackToTop />
      <AccessibilityPanel />
    </div>
  );
}
