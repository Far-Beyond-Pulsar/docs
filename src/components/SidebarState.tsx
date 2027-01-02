"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "docs-sidebar-expanded";

export default function SidebarState() {
  const rawPathname = usePathname();
  const pathname = rawPathname === "/" ? "/docs" : `/docs${rawPathname}`;

  useEffect(() => {
    const details = [...document.querySelectorAll<HTMLDetailsElement>("details[data-nav-slug]")];
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {
      // ignore
    }
    if (Array.isArray(saved)) {
      for (const item of details) item.open = saved.includes(item.dataset.navSlug ?? "");
    }
    const save = () => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(
            details.filter((item) => item.open).map((item) => item.dataset.navSlug ?? ""),
          ),
        );
      } catch {
        // ignore
      }
    };
    details.forEach((item) => item.addEventListener("toggle", save));
    return () => details.forEach((item) => item.removeEventListener("toggle", save));
  }, []);

  useEffect(() => {
    const sidebar = document.querySelector(".docs-sidebar");
    if (!sidebar) return;
    let active: HTMLAnchorElement | null = null;
    for (const link of sidebar.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const url = new URL(link.href);
      const isActive = url.origin === location.origin && url.pathname === pathname;
      if (isActive) {
        link.dataset.active = "true";
        active = link;
      } else {
        delete link.dataset.active;
      }
    }
    for (
      let details = active?.closest("details");
      details;
      details = details.parentElement?.closest("details")
    ) {
      details.open = true;
    }
  }, [pathname]);

  return null;
}
