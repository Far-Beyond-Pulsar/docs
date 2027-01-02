"use client";

import { useEffect, useRef } from "react";

const MIN = 180;
const MAX = 600;
const DEFAULT = 272;
const KEY = "docs-sidebar-left-width";

export default function SidebarResize() {
  const ref = useRef<HTMLDivElement>(null);
  const width = useRef(DEFAULT);
  const drag = useRef<{ x: number; width: number; grid: HTMLElement } | null>(null);

  const apply = (grid: HTMLElement, value: number) => {
    width.current = Math.max(MIN, Math.min(MAX, value));
    grid.style.setProperty("--docs-left-width", `${width.current}px`);
  };

  useEffect(() => {
    const grid = ref.current?.parentElement;
    if (!grid) return;
    let saved = DEFAULT;
    try {
      saved = Number(localStorage.getItem(KEY)) || DEFAULT;
    } catch {
      // ignore
    }
    apply(grid, saved);
  }, []);

  return (
    <div
      ref={ref}
      className="docs-sidebar-separator hidden lg:flex group relative items-center justify-center cursor-col-resize z-10 bg-transparent hover:bg-blue-500/10 transition-colors"
      aria-label="Resize left sidebar"
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(event) => {
        event.preventDefault();
        const grid = ref.current?.parentElement;
        if (!grid) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, width: width.current, grid };
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current) apply(current.grid, current.width + event.clientX - current.x);
      }}
      onPointerUp={() => {
        if (!drag.current) return;
        try {
          localStorage.setItem(KEY, String(width.current));
        } catch {
          // ignore
        }
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <div
        className="w-0.5 h-10 bg-gray-700 rounded group-hover:bg-blue-400 transition-colors"
        aria-hidden="true"
      />
    </div>
  );
}
