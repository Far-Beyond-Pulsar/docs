"use client";

import React, { useEffect, useLayoutEffect, useState } from "react";
import "./globals.css";
import Header from "../components/Header";
import Footer from "../components/Footer";
import NoticeBanner from "../components/NoticeBanner";
import { DevModeProvider } from "../components/DevMode";
import { Inter, JetBrains_Mono } from "next/font/google";
import { usePathname } from "next/navigation";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

const metadata = {
  title: "Pulsar Docs",
  description:
    "Documentation for the Pulsar game engine — a high-performance, open-source engine built entirely in Rust.",
};

// -----------------------------------------------------------------------------
// hooks & helper components
// -----------------------------------------------------------------------------

/**
 * Tracks whether the warning banner is still visible. It becomes false on the
 * first scroll event anywhere in the document (captured during capture phase).
 */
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

/**
 * Returns the current height of the fixed header element.
 */
function useHeaderHeight() {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = document.querySelector("header");
    const update = () => setHeight(el ? (el as HTMLElement).offsetHeight : 0);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return height;
}

/**
 * Returns the total vertical offset occupied by the fixed header and (optionally)
 * the banner. Recalculates on resize and whenever the banner visibility changes.
 */
function useHeaderOffset(bannerVisible: boolean) {
  const [offset, setOffset] = useState(0);

  useLayoutEffect(() => {
    const headerEl = document.querySelector("header");
    const bannerEl = document.querySelector("[data-notice-banner]");

    const update = () => {
      const h = headerEl ? (headerEl as HTMLElement).offsetHeight : 0;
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

// -----------------------------------------------------------------------------
// Root layout component
// -----------------------------------------------------------------------------

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDocsPage = pathname !== "/" && pathname !== "" && pathname !== "/search";

  const bannerVisible = useBannerVisibility();
  const headerHeight = useHeaderHeight();
  const offsetTop = useHeaderOffset(bannerVisible);

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="description" content={metadata.description} />
        <title>{metadata.title}</title>
      </head>

      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans bg-background text-foreground`}
      >
        <DevModeProvider>
          <Header />
          <NoticeBanner visible={bannerVisible} headerHeight={headerHeight} />

          {isDocsPage ? (
            <div
              style={{ paddingTop: `${offsetTop}px` }}
              className="transition-all duration-300 ease-out"
            >
              {children}
            </div>
          ) : (
            <div
              style={{ paddingTop: `${offsetTop}px` }}
              className="transition-all duration-300 ease-out"
            >
              <main className="grow w-full">{children}</main>
              <Footer />
            </div>
          )}
        </DevModeProvider>
      </body>
    </html>
  );
}
