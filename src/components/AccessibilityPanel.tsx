"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { loadAccessibilitySettings } from "./accessibility-settings";

const AccessibilityPanelContent = dynamic(() => import("./AccessibilityPanelContent"), {
  ssr: false,
});

export default function AccessibilityPanel() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    loadAccessibilitySettings();
  }, []);

  return (
    <>
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className={`fixed bottom-[76px] right-4 z-50 w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 focus:ring-offset-black ${
          isOpen ? "bg-blue-700 text-white" : "bg-blue-600 hover:bg-blue-700 text-white"
        }`}
        aria-label={isOpen ? "Close accessibility panel" : "Open accessibility panel"}
        aria-expanded={isOpen}
        title="Accessibility options"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M13.76 17.5a5 5 0 0 0-6.88-6" />
          <path d="M18 19v-5.78a1 1 0 0 0-1.196-.98L13 13" />
          <path d="M4.24 14.5a5 5 0 0 0 6.88 6" />
          <path d="m5 8 2.527-2.527a1 1 0 0 1 1.091-.215l4.802 2a.5.5 0 0 1 .215.753L11.14 11.5" />
          <circle cx="16" cy="4" r="1" fill="currentColor" />
        </svg>
      </button>
      {isOpen && <AccessibilityPanelContent onClose={() => setIsOpen(false)} />}
    </>
  );
}
