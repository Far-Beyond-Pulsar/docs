"use client";

import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";
import { DevModeSwitch, useDevMode } from "@/components/DevMode";
import VersionMenu from "@/components/VersionMenu";
import { openSearch } from "@/components/SearchDialog";
import { isDevDoc } from "@/utils/audience";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown, ChevronRight } from "lucide-react";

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
}

function hasActivePage(section: NavSection | NavItem, currentPath: string): boolean {
  if ("path" in section && section.path && currentPath.startsWith(section.path)) {
    return true;
  }
  if (section.children) {
    return section.children.some((child) => hasActivePage(child, currentPath));
  }
  return false;
}

export default function DocsSidebar({ navigation }: DocsSidebarProps) {
  const rawPathname = usePathname();
  const { dev } = useDevMode();
  // item.path values are absolute like /docs/core-concepts/Helio.
  // usePathname() strips basePath, so /core-concepts/Helio comes back — prepend it.
  const pathname = rawPathname === "/" ? "/docs" : `/docs${rawPathname}`;
  const [expandedSections, setExpandedSections] = useState<Set<string>>(() => {
    const expanded = new Set(navigation.map((section) => section.slug));
    function visit(items: NavItem[]) {
      for (const item of items) {
        if (item.path && (pathname === item.path || pathname.startsWith(item.path + "/")))
          expanded.add(item.slug);
        if (item.children) visit(item.children);
      }
    }
    for (const section of navigation) visit(section.children || []);
    return expanded;
  });
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Load expanded sections from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("docs-sidebar-expanded");
      if (saved) {
        setExpandedSections(new Set(JSON.parse(saved)));
      } else {
        // Expand all sections by default
        const allSlugs = navigation.map((section) => section.slug);
        setExpandedSections(new Set(allSlugs));
      }
    } catch (error) {
      console.error("Error loading sidebar state:", error);
    } finally {
      setPreferencesLoaded(true);
    }
  }, [navigation]);

  // Save expanded sections to localStorage
  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      localStorage.setItem("docs-sidebar-expanded", JSON.stringify(Array.from(expandedSections)));
    } catch (error) {
      console.error("Error saving sidebar state:", error);
    }
  }, [expandedSections, preferencesLoaded]);

  // Auto-expand section and nested items containing current page
  useEffect(() => {
    const expandPath = (items: NavItem[], currentPath: string): string[] => {
      const toExpand: string[] = [];

      for (const item of items) {
        if (item.path === currentPath || currentPath.startsWith(`${item.path}/`)) {
          toExpand.push(item.slug);
        }
        if (item.children) {
          const childExpansions = expandPath(item.children, currentPath);
          if (childExpansions.length > 0) {
            toExpand.push(item.slug, ...childExpansions);
          }
        }
      }

      return toExpand;
    };

    for (const section of navigation) {
      if (hasActivePage(section, pathname)) {
        const itemsToExpand = [section.slug];
        if (section.children) {
          itemsToExpand.push(...expandPath(section.children, pathname));
        }
        setExpandedSections((prev) => {
          const next = new Set(prev);
          itemsToExpand.forEach((slug) => next.add(slug));
          return next;
        });
      }
    }
  }, [pathname, navigation]);

  const toggleSection = (slug: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  };

  const renderNavItem = (item: NavItem, depth: number = 0) => {
    const isActive = item.path === pathname;
    const hasChildren = item.children && item.children.length > 0;
    const isExpanded = expandedSections.has(item.slug);
    const hasPath = !!item.path; // Only clickable if it has a path

    // Calculate indentation based on depth
    // depth 0: ml-2 (under main section)
    // depth 1: ml-6 (nested)
    // depth 2: ml-10 (double nested)
    // depth 3+: ml-14 (triple nested)
    const indentClass =
      depth === 0 ? "ml-2" : depth === 1 ? "ml-6" : depth === 2 ? "ml-10" : "ml-14";

    return (
      <div key={item.slug}>
        <div className={`flex items-center ${indentClass}`}>
          {hasChildren ? (
            <button
              onClick={() => toggleSection(item.slug)}
              className="mr-1 flex-shrink-0 rounded p-1 hover:bg-card"
              aria-label={isExpanded ? "Collapse" : "Expand"}
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              )}
            </button>
          ) : (
            <div className="w-6 flex-shrink-0" />
          )}

          {hasPath ? (
            <Link
              href={docRoute(item.path)}
              className={`flex flex-1 items-center gap-2 rounded-lg px-3 py-2 transition-colors ${
                isActive
                  ? "bg-accent font-semibold text-primary"
                  : "text-muted-foreground hover:bg-card hover:text-foreground"
              }`}
              onClick={() => setIsMobileOpen(false)}
            >
              {item.icon}
              <span className="text-sm">{item.title}</span>
            </Link>
          ) : (
            <div className="flex flex-1 cursor-default items-center gap-2 px-3 py-2 text-muted-foreground">
              {item.icon}
              <span className="text-sm">{item.title}</span>
            </div>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-1">
            {item
              .children!.sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
              .map((child) => renderNavItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const sidebarContent = (
    <nav className="h-full bg-background px-5 pt-8 pb-6">
      <button
        type="button"
        onClick={() => openSearch()}
        className="mb-6 flex w-full cursor-pointer items-center justify-between rounded-md border border-border px-3 py-2.5 text-sm text-muted-foreground hover:text-foreground"
      >
        Search documentation{" "}
        <kbd className="text-xs" aria-hidden="true">
          Ctrl K
        </kbd>
      </button>
      <VersionMenu />
      <DevModeSwitch className="mb-5" />

      {/* Logo/Title */}
      <Link
        href="/"
        className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground transition-colors hover:text-primary"
        onClick={() => setIsMobileOpen(false)}
      >
        <BookOpen className="h-4 w-4" />
        <span>{dev ? "Developer documentation" : "Documentation"}</span>
      </Link>

      {/* Navigation sections */}
      {navigation && navigation.length > 0 ? (
        <div className="space-y-6">
          {navigation
            .filter((section) => isDevDoc(section.slug) === dev)
            .map((section) => {
              const isExpanded = expandedSections.has(section.slug);

              // Only have a clickable path if index page exists
              const sectionPath = section.indexPage?.path;
              const isSectionActive = sectionPath && pathname === sectionPath;
              const hasIndexPage = !!section.indexPage;

              return (
                <div key={section.slug}>
                  {/* Section header */}
                  <div className="flex items-center">
                    <button
                      onClick={() => toggleSection(section.slug)}
                      className="mr-1 flex-shrink-0 rounded p-1 hover:bg-card"
                      aria-label={isExpanded ? "Collapse" : "Expand"}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>

                    {hasIndexPage ? (
                      <Link
                        href={docRoute(sectionPath)}
                        className={`flex flex-1 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                          isSectionActive
                            ? "bg-accent text-primary"
                            : "text-foreground hover:bg-card hover:text-foreground"
                        }`}
                        onClick={() => setIsMobileOpen(false)}
                      >
                        {section.icon}
                        <span>{section.title}</span>
                      </Link>
                    ) : (
                      <div className="flex flex-1 cursor-default items-center gap-2 px-3 py-2 text-sm font-semibold text-muted-foreground">
                        {section.icon}
                        <span>{section.title}</span>
                      </div>
                    )}
                  </div>

                  {/* Section items */}
                  {isExpanded && section.children && (
                    <div className="mt-2 space-y-1">
                      {section.children
                        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
                        .map((item) => renderNavItem(item, 0))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      ) : (
        <div className="text-sm text-muted-foreground">
          <p>Loading navigation...</p>
        </div>
      )}
    </nav>
  );

  return (
    <>
      {/* Mobile toggle button */}
      <button
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="fixed right-4 bottom-4 z-50 rounded-full bg-accent p-3 text-primary shadow-lg hover:bg-border lg:hidden"
        aria-label="Toggle navigation"
      >
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 6h16M4 12h16M4 18h16"
          />
        </svg>
      </button>

      {/* Mobile sidebar */}
      {isMobileOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-background/50 lg:hidden"
            onClick={() => setIsMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 w-80 bg-background shadow-xl lg:hidden">
            {sidebarContent}
          </div>
        </>
      )}

      {/* Desktop sidebar - just return the content directly */}
      {sidebarContent}
    </>
  );
}
