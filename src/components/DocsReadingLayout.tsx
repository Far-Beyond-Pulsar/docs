import DocsSidebar from "@/components/DocsSidebar";
import TableOfContents from "@/components/TableOfContents";
import Breadcrumbs from "@/components/Breadcrumbs";
import BackToTop from "@/components/BackToTop";
import AccessibilityPanel from "@/components/AccessibilityPanel";
import SidebarResize from "@/components/SidebarResize";
import MobileDocsMenu from "@/components/MobileDocsMenu";

interface Heading {
  level: number;
  text: string;
  slug: string;
  callouts?: string[];
}

export default function DocsReadingLayout({
  children,
  navigation,
  pathname,
  headings,
}: {
  children: React.ReactNode;
  navigation: any[];
  pathname: string;
  headings: Heading[];
}) {
  return (
    <div className="docs-layout">
      <MobileDocsMenu />
      <div className="docs-reading-grid overflow-hidden overscroll-none min-w-0">
        <aside className="docs-sidebar-panel border-r border-divider bg-background">
          <DocsSidebar navigation={navigation} pathname={pathname} />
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
          <div className="flex justify-center items-start lg:px-[2%]">
            <div className="flex-[0_1_62.325rem] min-w-0 px-5 lg:px-8 xl:px-12 py-8 lg:py-12">
              <Breadcrumbs pathname={pathname} />
              {children}
            </div>
            <nav
              aria-label="On this page"
              className="docs-toc hidden lg:block sticky top-6 shrink-0 w-60 overflow-y-auto overscroll-contain"
            >
              <TableOfContents headings={headings} />
            </nav>
          </div>
        </main>
      </div>

      <BackToTop />
      <AccessibilityPanel />
      <SidebarResize />
    </div>
  );
}
