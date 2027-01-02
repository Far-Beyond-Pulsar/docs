"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const VersionMenuContent = dynamic(() => import("./VersionMenuContent"), { ssr: false });
const CURRENT = process.env.NEXT_PUBLIC_DOCS_VERSION || "";
const label = CURRENT.replace(/ \(.*\)$/, "");

export default function VersionMenu() {
  const [opened, setOpened] = useState(false);

  if (!CURRENT) return null;
  if (opened) return <VersionMenuContent initialOpen />;

  return (
    <div className="version-menu mb-5">
      <button
        type="button"
        className="version-button"
        aria-haspopup="listbox"
        aria-expanded="false"
        onClick={() => setOpened(true)}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" />
          <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />
        </svg>
        <span>Version</span>
        <span className="version-current">{label}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="version-chevron"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    </div>
  );
}
