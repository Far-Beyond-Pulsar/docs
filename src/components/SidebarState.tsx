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
    if (sidebar) {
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
      let node: HTMLElement | null = active;
      while (node) {
        const details = node.closest("details");
        if (!details) break;
        details.open = true;
        node = details.parentElement;
      }
    }

    const main = document.querySelector(".docs-main");
    if (!main) return;
    const hash = window.location.hash.slice(1);
    const target = hash ? document.getElementById(hash) : null;
    if (target && main.contains(target)) {
      main.scrollTop +=
        target.getBoundingClientRect().top -
        main.getBoundingClientRect().top -
        window.innerHeight * 0.45;
    } else {
      main.scrollTop = 0;
    }
  }, [pathname]);

  return null;
}
