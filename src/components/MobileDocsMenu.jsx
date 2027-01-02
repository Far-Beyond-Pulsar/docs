"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export default function MobileDocsMenu() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const layout = document.querySelector(".docs-layout");
    layout?.classList.toggle("mobile-nav-open", open);
    return () => layout?.classList.remove("mobile-nav-open");
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="docs-mobile-menu-button lg:hidden p-2 bg-panel border border-divider rounded-lg"
        aria-label="Toggle navigation"
      >
        {open ? (
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        )}
      </button>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="docs-mobile-overlay lg:hidden"
        />
      )}
    </>
  );
}
