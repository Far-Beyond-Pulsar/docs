"use client";

import { useEffect } from "react";

const STORAGE_KEY = "docs-sidebar-expanded";

export default function SidebarState() {
  useEffect(() => {
    const details = [...document.querySelectorAll<HTMLDetailsElement>("details[data-nav-slug]")];
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch {
      // ignore
    }
    if (Array.isArray(saved)) {
      for (const item of details) {
        item.open = saved.includes(item.dataset.navSlug ?? "");
      }
    }
    for (const item of details) {
      if (item.dataset.active === "true") item.open = true;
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
    save();
    details.forEach((item) => item.addEventListener("toggle", save));
    return () => details.forEach((item) => item.removeEventListener("toggle", save));
  }, []);

  return null;
}
