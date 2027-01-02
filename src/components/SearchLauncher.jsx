"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SEARCH_EVENT } from "./search-events";

const SearchDialog = dynamic(() => import("./SearchDialog"), { ssr: false });

export default function SearchLauncher() {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [initialQuery, setInitialQuery] = useState("");

  useEffect(() => {
    const show = (event) => {
      setInitialQuery(typeof event.detail === "string" ? event.detail : "");
      setLoaded(true);
      setOpen(true);
    };
    const keys = (event) => {
      const typing = event.target.closest?.("input, textarea, select, [contenteditable]");
      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        setInitialQuery("");
        setLoaded(true);
        setOpen(true);
      }
    };
    window.addEventListener(SEARCH_EVENT, show);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener(SEARCH_EVENT, show);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  if (!loaded) return null;
  return (
    <SearchDialog open={open} initialQuery={initialQuery} onOpenChange={(next) => setOpen(next)} />
  );
}
