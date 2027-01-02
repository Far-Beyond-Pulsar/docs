import type { ReactNode } from "react";
import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { docRoute } from "@/utils/doc-routes";
import { DevModeSwitch } from "@/components/DevMode";
import VersionMenu from "@/components/VersionMenu";
import SearchButton from "@/components/SearchButton";
import SidebarState from "@/components/SidebarState";
import { isDevDoc } from "@/utils/audience";

interface NavItem {
  title: string;
  slug: string;
  path?: string;
  icon?: ReactNode;
  type?: "page" | "category";
  children?: NavItem[];
  order?: number;
}

interface NavSection {
  title: string;
  slug: string;
  icon?: ReactNode;
  description?: string;
  order?: number;
  collapsed?: boolean;
  children: NavItem[];
  indexPage?: {
    title: string;
    slug: string;
    path: string;
    icon?: ReactNode;
  };
}

interface DocsSidebarProps {
  navigation: NavSection[];
  pathname: string;
}

function sorted<T extends { order?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

function containsPath(item: NavItem | NavSection, pathname: string): boolean {
  if (
    "path" in item &&
    item.path &&
    (item.path === pathname || pathname.startsWith(`${item.path}/`))
  )
    return true;
  return item.children?.some((child) => containsPath(child, pathname)) ?? false;
}

function indentClass(depth: number): string {
  return depth === 0 ? "ml-2" : depth === 1 ? "ml-6" : depth === 2 ? "ml-10" : "ml-14";
}

function NavItemRow({ item, pathname, depth }: { item: NavItem; pathname: string; depth: number }) {
  const isActive = item.path === pathname;
  const hasPath = !!item.path;
  const children = item.children?.length ? sorted(item.children) : [];

  const link = hasPath ? (
    <Link
      href={docRoute(item.path)}
      prefetch={false}
      className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg transition-colors ${
        isActive
          ? "bg-white/[0.07] text-accent font-semibold"
          : "hover:bg-panel text-muted hover:text-white"
      }`}
    >
      {item.icon}
      <span className="text-sm">{item.title}</span>
    </Link>
  ) : (
    <div className="flex-1 flex items-center gap-2 px-3 py-2 text-muted cursor-default">
      {item.icon}
      <span className="text-sm">{item.title}</span>
    </div>
  );

  if (!children.length) {
    return (
      <div className={`flex items-center ${indentClass(depth)}`}>
        <div className="w-6 flex-shrink-0" />
        {link}
      </div>
    );
  }

  const activeBranch = containsPath(item, pathname);
  return (
    <details
      className="docs-nav-details"
      data-nav-slug={item.slug}
      data-active={activeBranch ? "true" : undefined}
      open={activeBranch || undefined}
    >
      <summary className={`docs-nav-summary flex items-center ${indentClass(depth)}`}>
        <span className="docs-nav-chevron p-1 hover:bg-panel rounded mr-1 flex-shrink-0">
          <ChevronRight className="w-4 h-4 text-muted" />
        </span>
        {link}
      </summary>
      <div className="mt-1">
        {children.map((child) => (
          <NavItemRow key={child.slug} item={child} pathname={pathname} depth={depth + 1} />
        ))}
      </div>
    </details>
  );
}

export default function DocsSidebar({ navigation, pathname }: DocsSidebarProps) {
  const dev = isDevDoc(pathname);
  const sections = navigation.filter((section) => isDevDoc(section.slug) === dev);

  return (
    <nav className="docs-sidebar h-full bg-background px-5 pt-8 pb-6">
      <SearchButton />
      <VersionMenu />
      <DevModeSwitch className="mb-5" />

      <Link
        href="/"
        prefetch={false}
        className="flex items-center gap-2 mb-4 text-sm font-semibold text-white hover:text-accent transition-colors "
      >
        <BookOpen className="w-4 h-4" />
        <span>{dev ? "Developer documentation" : "Documentation"}</span>
      </Link>

      {sections.length > 0 ? (
        <div className="space-y-6">
          {sections.map((section) => {
            const sectionPath = section.indexPage?.path;
            const isSectionActive = sectionPath && pathname === sectionPath;
            const activeBranch = containsPath(section, pathname);
            return (
              <details
                className="docs-nav-details"
                key={section.slug}
                data-nav-slug={section.slug}
                data-active={activeBranch ? "true" : undefined}
                open
              >
                <summary className="docs-nav-summary flex items-center">
                  <span className="docs-nav-chevron p-1 hover:bg-panel rounded mr-1 flex-shrink-0">
                    <ChevronRight className="w-4 h-4 text-muted" />
                  </span>
                  {sectionPath ? (
                    <Link
                      href={docRoute(sectionPath)}
                      prefetch={false}
                      className={`flex-1 flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg transition-colors ${
                        isSectionActive
                          ? "bg-white/[0.07] text-accent"
                          : "text-gray-200 hover:bg-panel hover:text-white"
                      }`}
                    >
                      {section.icon}
                      <span>{section.title}</span>
                    </Link>
                  ) : (
                    <div className="flex-1 flex items-center gap-2 px-3 py-2 text-sm font-semibold text-muted cursor-default">
                      {section.icon}
                      <span>{section.title}</span>
                    </div>
                  )}
                </summary>
                {(section.children?.length ?? 0) > 0 && (
                  <div className="mt-2 space-y-1">
                    {sorted(section.children).map((item) => (
                      <NavItemRow key={item.slug} item={item} pathname={pathname} depth={0} />
                    ))}
                  </div>
                )}
              </details>
            );
          })}
        </div>
      ) : (
        <div className="text-muted text-sm">
          <p>Loading navigation...</p>
        </div>
      )}
      <SidebarState />
    </nav>
  );
}
