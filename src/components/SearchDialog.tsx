"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { docRoute } from "@/utils/doc-routes";
import { useDevMode } from "@/components/DevMode";
import { isDevDoc } from "@/utils/audience";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
const EVENT = "docs-search";

type SearchDoc = {
  id: string;
  title: string;
  description: string;
  url: string;
  slug: string;
  excerpt: string;
  searchText: string;
};

/** Opens the search over the current page, optionally with a query filled in. */
export function openSearch(query = ""): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: query }));
}

export default function SearchDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const { dev } = useDevMode();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [docs, setDocs] = useState<SearchDoc[] | null>(null);
  const [failed, setFailed] = useState(false);
  const selectionKey = `${query}\u0000${dev}`;
  const [selection, setSelection] = useState({ key: selectionKey, index: 0 });
  const selected = selection.key === selectionKey ? selection.index : 0;
  const open = openOn === pathname;

  useEffect(() => {
    const show = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === "string" && event.detail) {
        setQuery(event.detail);
      }
      setFailed(false);
      setOpenOn(pathname);
    };
    // Ctrl+K anywhere; "/" when the reader is not typing somewhere.
    const keys = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof Element && target.closest("input, textarea, select, [contenteditable]");
      if (
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        setFailed(false);
        setOpenOn(pathname);
      }
    };
    window.addEventListener(EVENT, show);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener(EVENT, show);
      window.removeEventListener("keydown", keys);
    };
  }, [pathname]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      input.current?.select();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  // The index is only fetched once somebody searches.
  useEffect(() => {
    if (!open || docs) return;
    fetch(`${BASE}/search-index.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Search index unavailable");
        const data: { docs: SearchDoc[] } = await response.json();
        setDocs(data.docs || []);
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

  const go = (doc: SearchDoc) => {
    setOpenOn(null);
    router.push(docRoute(doc.url || doc.slug));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.length) return;
      const next =
        (selected + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length;
      setSelection({ key: selectionKey, index: next });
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
      onClose={() => setOpenOn(null)}
      onClick={(event) => {
        if (event.target === dialog.current) setOpenOn(null);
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
          <button type="button" onClick={() => setOpenOn(null)} aria-label="Close search">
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
                onMouseMove={() => setSelection({ key: selectionKey, index })}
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
