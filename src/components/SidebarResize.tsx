"use client";

import { useEffect } from "react";

const MIN = 180;
const MAX = 600;
const DEFAULT = 272;
const KEY = "docs-sidebar-left-width";

export default function SidebarResize() {
  useEffect(() => {
    const grid = document.querySelector<HTMLElement>(".docs-reading-grid");
    const separator = document.querySelector<HTMLElement>(".docs-sidebar-separator");
    if (!grid || !separator) return;
    let width = DEFAULT;
    try {
      width = Number(localStorage.getItem(KEY)) || DEFAULT;
    } catch {
      // ignore
    }
    const apply = (value: number) => {
      width = Math.max(MIN, Math.min(MAX, value));
      grid.style.setProperty("--docs-left-width", `${width}px`);
    };
    apply(width);

    const down = (event: PointerEvent) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = width;
      const move = (ev: PointerEvent) => apply(startWidth + ev.clientX - startX);
      const up = () => {
        try {
          localStorage.setItem(KEY, String(width));
        } catch {
          // ignore
        }
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    };
    separator.addEventListener("pointerdown", down);
    return () => separator.removeEventListener("pointerdown", down);
  }, []);

  return null;
}
