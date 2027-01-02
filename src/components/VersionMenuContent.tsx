"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Tag } from "lucide-react";

/** One entry of versions.json, which scripts/build-versions.mjs writes. */
interface DocsVersion {
  name: string;
  label: string;
  /** Where the version is served, or its page on GitHub if the site no longer holds it. */
  url: string;
  external?: boolean;
}

const ROOT = "/docs";
const CURRENT = process.env.NEXT_PUBLIC_DOCS_VERSION || "";

export default function VersionMenuContent({ initialOpen = false }: { initialOpen?: boolean }) {
  const pathname = usePathname();
  const [versions, setVersions] = useState<DocsVersion[]>([]);
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!CURRENT) return;
    // The list belongs to the whole site, so an old version also offers the newer ones.
    fetch(`${ROOT}/versions.json`)
      .then((response) => (response.ok ? response.json() : { versions: [] }))
      .then((data) => setVersions(data.versions))
      .catch(() => {
        /* the page works without the menu */
      });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    // A touch screen would raise its keyboard over the list, so only a mouse goes to the search field.
    if (window.matchMedia("(pointer: fine)").matches) search.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [isOpen, versions.length]);

  useEffect(() => {
    if (isOpen) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [isOpen, active, id]);

  if (!versions.length) return null;

  const wanted = query.trim().toLowerCase();
  const found = versions.filter((version) =>
    `${version.name} ${version.label}`.toLowerCase().includes(wanted),
  );
  const current = versions.find((version) => version.name === CURRENT);

  const show = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        versions.findIndex((version) => version.name === CURRENT),
      ),
    );
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    button.current?.focus();
  };

  const open = async (name: string) => {
    const version = versions.find((entry) => entry.name === name);
    if (!version) return;
    if (version.external) {
      window.location.assign(version.url);
      return;
    }
    // Stay on the same page if that version has it.
    const page = version.url + (pathname === "/" ? "" : pathname);
    const found = await fetch(page, { method: "HEAD" }).then(
      (response) => response.ok,
      () => false,
    );
    window.location.assign(found ? page : version.url);
  };

  const choose = (name: string) => {
    close();
    if (name !== CURRENT) open(name);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!isOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        show();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (found.length ? (index + step + found.length) % found.length : 0));
    } else if (event.key === "Enter" && found[active]) {
      event.preventDefault();
      choose(found[active].name);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      setIsOpen(false);
    }
  };

  const released = versions.find((entry) => entry.url === ROOT);

  return (
    <div className="version-menu mb-5" ref={root} onKeyDown={onKeyDown}>
      <button
        type="button"
        ref={button}
        className="version-button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setIsOpen(false) : show())}
      >
        <Tag size={15} aria-hidden="true" />
        <span>Version</span>
        <span className="version-current">
          {(current?.label ?? CURRENT)?.replace(/ \(.*\)$/, "")}
        </span>
        <ChevronDown size={15} className="version-chevron" aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="version-popup">
          <input
            ref={search}
            className="version-search"
            type="text"
            role="combobox"
            aria-label="Search versions"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={found[active] ? `${id}-${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Search versions"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
          />
          <ul id={`${id}-list`} role="listbox" aria-label="Versions" className="version-list">
            {found.map((version, index) => (
              <li
                key={version.name}
                id={`${id}-${index}`}
                role="option"
                aria-selected={version.name === CURRENT}
                data-active={index === active}
                onPointerMove={() => setActive(index)}
                onClick={() => choose(version.name)}
              >
                <span>{version.label}</span>
                {version.name === CURRENT && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {!found.length && <p className="version-none">No version matches</p>}
        </div>
      )}
      {released && released.name !== CURRENT && (
        <p className="mt-2 text-xs text-muted">
          {CURRENT === "next"
            ? "These pages describe work that is not released yet. "
            : "These pages describe an older version. "}
          <button
            type="button"
            onClick={() => open(released.name)}
            className="cursor-pointer text-accent hover:underline"
            style={{ fontSize: "inherit" }}
          >
            Go to {released.name}
          </button>
        </p>
      )}
    </div>
  );
}
