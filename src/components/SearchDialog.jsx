"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { docRoute } from "@/utils/doc-routes";
import { useDevMode } from "@/components/DevMode";
import { isDevDoc } from "@/utils/audience";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
const EVENT = "docs-search";

/** Opens the search over the current page, optionally with a query filled in. */
export function openSearch(query = "") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: query }));
}

export default function SearchDialog() {
  const dialog = useRef(null);
  const input = useRef(null);
  const router = useRouter();
  const pathname = usePathname();
  const { dev } = useDevMode();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    const show = (event) => {
      if (typeof event.detail === "string" && event.detail) setQuery(event.detail);
      setOpen(true);
    };
    // Ctrl+K anywhere; "/" when the reader is not typing somewhere.
    const keys = (event) => {
      const typing = event.target.closest?.("input, textarea, select, [contenteditable]");
      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener(EVENT, show);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener(EVENT, show);
      window.removeEventListener("keydown", keys);
    };
  }, []);

  useEffect(() => {
    if (open && !dialog.current.open) {
      dialog.current.showModal();
      input.current.select();
    } else if (!open && dialog.current.open) {
      dialog.current.close();
    }
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    setSelected(0);
  }, [query, dev]);

  // The index is only fetched once somebody searches.
  useEffect(() => {
    if (!open || docs) return;
    setFailed(false);
    fetch(`${BASE}/search-index.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Search index unavailable");
        setDocs((await response.json()).docs || []);
      })
      .catch(() => setFailed(true));
  }, [open, docs]);

  const wanted = query.trim().toLowerCase();
  const terms = wanted.split(/\s+/).filter(Boolean);
  const results =
    wanted && docs
      ? docs
          .filter(
            (doc) =>
              isDevDoc(doc.slug) === dev && terms.every((term) => doc.searchText.includes(term)),
          )
          .sort(
            (a, b) =>
              Number(b.title.toLowerCase().includes(wanted)) -
              Number(a.title.toLowerCase().includes(wanted)),
          )
      : [];

  const go = (doc) => {
    setOpen(false);
    router.push(docRoute(doc.url || doc.slug));
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.length) return;
      const next =
        (selected + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length;
      setSelected(next);
      document.getElementById(`search-result-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      go(results[selected]);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="docs-search-dialog"
      aria-label="Search documentation"
      onClose={() => setOpen(false)}
      onClick={(event) => {
        if (event.target === dialog.current) setOpen(false);
      }}
    >
      <div className="docs-search-panel">
        <div className="docs-search-box">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={dev ? "Search developer docs" : "Search documentation"}
            aria-label="Search documentation"
          />
          <button type="button" onClick={() => setOpen(false)} aria-label="Close search">
            <X size={18} />
          </button>
        </div>
        <p className="docs-search-status" role="status">
          {failed
            ? "The search index could not load. Close and try again."
            : !docs
              ? "Loading documentation…"
              : !wanted
                ? "Type to search. Arrows move, Enter opens, Esc closes."
                : `${results.length} results`}
        </p>
        <ul className="docs-search-list">
          {results.map((doc, index) => (
            <li key={doc.id}>
              <button
                type="button"
                id={`search-result-${index}`}
                className={index === selected ? "selected" : undefined}
                onMouseMove={() => setSelected(index)}
                onClick={() => go(doc)}
              >
                <strong>{doc.title}</strong>
                <span>{doc.description || doc.excerpt}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
