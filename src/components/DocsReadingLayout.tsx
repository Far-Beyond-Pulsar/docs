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

        <div
          className="docs-sidebar-separator hidden lg:flex group relative items-center justify-center cursor-col-resize z-10 bg-transparent hover:bg-blue-500/10 transition-colors"
          aria-label="Resize left sidebar"
          role="separator"
          aria-orientation="vertical"
        >
          <div
            className="w-0.5 h-10 bg-gray-700 rounded group-hover:bg-blue-400 transition-colors"
            aria-hidden="true"
          />
        </div>

        <main className="docs-main h-full overflow-y-scroll overflow-x-hidden overscroll-contain min-w-0">
          <span id="top" />
          {children}
          <BackToTop />
        </main>
      </div>

      <AccessibilityPanel />
      <SidebarResize />
    </div>
  );
}
