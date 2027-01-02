"use client";

import { useEffect, useRef, useState, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import DocsSidebar from "@/components/DocsSidebar";
import TableOfContents from "@/components/TableOfContents";
import Breadcrumbs from "@/components/Breadcrumbs";
import BackToTop from "@/components/BackToTop";
import AccessibilityPanel from "@/components/AccessibilityPanel";
import { Menu, X } from "lucide-react";

const LEFT_SIDEBAR_MIN = 180;
const LEFT_SIDEBAR_MAX = 600;
const LEFT_SIDEBAR_DEFAULT = 272;

function useBannerVisibility() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!visible) return;
    const handler = () => setVisible(false);
    document.addEventListener("scroll", handler, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", handler, { capture: true });
  }, [visible]);
  return visible;
}
function useHeaderOffset(bannerVisible: boolean) {
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const headerEl = document.querySelector("header");
    const bannerEl = document.querySelector("[data-notice-banner]");
    const update = () => {
      const h = headerEl?.offsetHeight || 0;
      const b = bannerVisible && bannerEl ? (bannerEl as HTMLElement).offsetHeight : 0;
      setOffset(h + b);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update);
    };
  }, [bannerVisible]);
  return offset;
}

export default function DocsReadingLayout({
  children,
  navigation,
}: {
  children: React.ReactNode;
  navigation: any[];
}) {
  const pathname = usePathname();
  const bannerVisible = useBannerVisibility();
  const topOffset = useHeaderOffset(bannerVisible);
  const [headings, setHeadings] = useState<any[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [leftWidth, setLeftWidth] = useState(LEFT_SIDEBAR_DEFAULT);
  const currentLeftWidth = useRef(LEFT_SIDEBAR_DEFAULT);

  useEffect(() => {
    currentLeftWidth.current = leftWidth;
  }, [leftWidth]);

  useEffect(() => {
    try {
      const savedLeft = localStorage.getItem("docs-sidebar-left-width");
      if (savedLeft) {
        const w = Number(savedLeft);
        setLeftWidth(w);
        currentLeftWidth.current = w;
      }
    } catch {
      /* ignore */
    }
  }, []);

  const handleResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = currentLeftWidth.current;

    const onMove = (ev: PointerEvent) => {
      const w = Math.max(
        LEFT_SIDEBAR_MIN,
        Math.min(LEFT_SIDEBAR_MAX, startWidth + ev.clientX - startX),
      );
      currentLeftWidth.current = w;
      setLeftWidth(w);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem("docs-sidebar-left-width", String(currentLeftWidth.current));
      } catch {
        /* ignore */
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const mainRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const article = mainRef.current;
    const data = article?.querySelector("#toc-data")?.getAttribute("data-headings");
    try {
      setHeadings(data ? JSON.parse(data) : []);
    } catch {
      setHeadings([]);
    }
    setMobileMenuOpen(false);
    const hash = window.location.hash.slice(1);
    const target = hash ? document.getElementById(hash) : null;
    if (article && target && article.contains(target)) {
      article.scrollTop +=
        target.getBoundingClientRect().top -
        article.getBoundingClientRect().top -
        window.innerHeight * 0.45;
    } else if (article) {
      article.scrollTop = 0;
    }
  }, [pathname, children]);

  useEffect(() => {
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, []);

  return (
    <div className="docs-layout">
      {/* Mobile Menu Button */}
      <button
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        className="lg:hidden fixed z-50 p-2 bg-panel border border-divider rounded-lg hover:bg-panel transition-colors"
        style={{ top: `${topOffset - 48}px`, left: "1rem" }}
        aria-label="Toggle menu"
      >
        {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {/* Mobile Navigation Overlay */}
      {mobileMenuOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-background/50 backdrop-blur-sm z-40"
            style={{ top: `${topOffset}px` }}
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            className="lg:hidden fixed left-0 bottom-0 w-80 max-w-[85vw] border-r border-divider bg-background z-50 overflow-y-scroll"
            style={{ top: `${topOffset}px` }}
          >
            <DocsSidebar navigation={navigation} />
          </aside>
        </>
      )}

      {/* Desktop Layout */}
      <div
        className="grid fixed inset-0 overflow-hidden overscroll-none min-w-0 docs-reading-grid"
        style={
          {
            top: `${topOffset}px`,
            "--docs-left-width": `${leftWidth}px`,
          } as React.CSSProperties
        }
      >
        <aside className="hidden lg:block border-r border-divider bg-background h-full overflow-y-scroll overflow-x-hidden overscroll-contain">
          <DocsSidebar navigation={navigation} />
        </aside>

        <div
          className="hidden lg:flex group relative items-center justify-center cursor-col-resize z-10 bg-transparent hover:bg-accent/10 transition-colors"
          onPointerDown={(e) => handleResizeStart(e)}
          aria-label="Resize left sidebar"
          role="separator"
          aria-orientation="vertical"
        >
          <div
            className="w-0.5 h-10 bg-divider-strong rounded group-hover:bg-accent transition-colors"
            aria-hidden="true"
          />
        </div>

        <main
          ref={mainRef}
          className="h-full overflow-y-scroll overflow-x-hidden overscroll-contain min-w-0"
        >
          <div className="flex justify-center items-start lg:px-[2%]">
            <div className="flex-[0_1_62.325rem] min-w-0 px-5 lg:px-8 xl:px-12 py-8 lg:py-12">
              <Breadcrumbs />
              {children}
            </div>
            <nav
              aria-label="On this page"
              className="docs-toc hidden lg:block sticky top-6 shrink-0 w-60 overflow-y-auto overscroll-contain"
              style={{ maxHeight: `calc(100vh - ${topOffset}px - 3rem)` }}
            >
              <TableOfContents headings={headings} />
            </nav>
          </div>
        </main>
      </div>

      <BackToTop />
      <AccessibilityPanel />
    </div>
  );
}
