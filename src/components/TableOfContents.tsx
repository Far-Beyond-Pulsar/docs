"use client";

import React, { useState, useEffect } from "react";

interface Heading {
  level: number;
  text: string;
  slug: string;
  callouts?: string[];
}

interface TableOfContentsProps {
  headings: Heading[];
}

// SVG path data for callout icons (from remark-github-blockquote-alert)
const CALLOUT_PATHS = {
  note: "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
  tip: "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z",
  important:
    "M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  warning:
    "M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  caution:
    "M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
};

// Colors for each callout type (matching the markdown-alert styles)
const CALLOUT_COLORS = {
  note: "#3b82f6", // blue
  tip: "#10b981", // green
  important: "#a855f7", // purple
  warning: "#f59e0b", // yellow/orange
  caution: "#ef4444", // red
};

// Component to render a single callout icon
function CalloutIcon({ type }: { type: string }) {
  const path = CALLOUT_PATHS[type as keyof typeof CALLOUT_PATHS];
  const color = CALLOUT_COLORS[type as keyof typeof CALLOUT_COLORS];

  if (!path) return null;

  return (
    <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 16 16" fill={color} aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

// A heading jumped to lands this far down the window, not against the top.
const jumpGap = () => window.innerHeight * 0.45;

// A smooth scroll of our own: the browser's one stops short when code blocks load on
// the way and change the page's height. The target is read again on every frame, and
// scrolling by hand (which makes `wanted` false) takes over.
function scrollToHeading(main: Element, element: Element, wanted: () => boolean) {
  const target = () =>
    Math.min(
      main.scrollTop +
        element.getBoundingClientRect().top -
        main.getBoundingClientRect().top -
        jumpGap(),
      main.scrollHeight - main.clientHeight,
    );
  const from = main.scrollTop;
  const started = performance.now();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = (now: number) => {
    if (!wanted()) return;
    const t = calm ? 1 : Math.min(1, Math.max(0, (now - started) / 450));
    const eased = 1 - Math.pow(1 - t, 3);
    main.scrollTo({ top: from + (target() - from) * eased, behavior: "instant" });
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  [700, 1400].forEach((delay) =>
    window.setTimeout(() => {
      if (wanted()) main.scrollTo({ top: target(), behavior: "instant" });
    }, delay),
  );
}

// Marks the heading's words, not the whole row: the stroke is sized to the text.
function drawHighlighter(element: HTMLElement) {
  element.classList.remove("heading-mark");
  const words = document.createRange();
  words.selectNodeContents(element);
  const text = words.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = box.width / element.offsetWidth || 1; // the content is zoomed
  element.style.setProperty("--mark-left", `${(text.left - box.left) / scale}px`);
  element.style.setProperty("--mark-top", `${(text.top - box.top) / scale}px`);
  element.style.setProperty("--mark-width", `${text.width / scale}px`);
  element.style.setProperty("--mark-height", `${text.height / scale}px`);
  void element.offsetWidth; // restart the animation
  element.classList.add("heading-mark");
}

export default function TableOfContents({ headings }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState<string>("");
  const activeItemRef = React.useRef<HTMLLIElement>(null);

  // Auto-scroll active item into view when it changes, but use a non-animated "nearest" strategy
  useEffect(() => {
    // Scroll only the list. scrollIntoView would also move the page it sits in,
    // which cancels the jump to a heading.
    const item = activeItemRef.current;
    const list = item?.closest(".docs-toc");
    if (!item || !list) return;
    const itemRect = item.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    if (itemRect.top < listRect.top) list.scrollTop -= listRect.top - itemRect.top;
    else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
  }, [activeId]);

  // A clicked heading stays highlighted until the reader scrolls by hand.
  const clickedRef = React.useRef(false);

  useEffect(() => {
    const main = document.querySelector("main");
    if (!main) return;
    clickedRef.current = false;

    // The current heading is the last one above a reading line where jumps land. Over
    // the last screen the line slides down, so headings that can never reach the top
    // still get their turn.
    const update = () => {
      if (clickedRef.current) return;
      const remaining = main.scrollHeight - main.clientHeight - main.scrollTop;
      const slide = Math.max(
        0,
        1 - remaining / Math.min(main.clientHeight, main.scrollHeight - main.clientHeight || 1),
      );
      const gap = jumpGap() + 8;
      const line = main.getBoundingClientRect().top + gap + slide * (main.clientHeight - gap);
      let current = "";
      for (const { slug, level } of headings) {
        if (level < 2 || level > 3) continue;
        const element = document.getElementById(slug);
        if (!element) continue;
        if (current && element.getBoundingClientRect().top > line) break;
        current = slug;
      }
      setActiveId(current);
    };
    const release = () => {
      clickedRef.current = false;
    };

    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    events.forEach((name) => main.addEventListener(name, release, { passive: true }));
    main.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      events.forEach((name) => main.removeEventListener(name, release));
      main.removeEventListener("scroll", update);
    };
  }, [headings]);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    e.preventDefault();
    const element = document.getElementById(slug);
    if (element) {
      const mainContent = document.querySelector("main");

      if (mainContent) scrollToHeading(mainContent, element, () => clickedRef.current);

      drawHighlighter(element);

      // Update URL
      window.history.pushState(null, "", `#${slug}`);
      setActiveId(slug);
      clickedRef.current = true;
    }
  };

  if (!headings || headings.length === 0) {
    return null;
  }

  // Filter headings to only show H2 and H3
  const filteredHeadings = headings.filter((h) => h.level >= 2 && h.level <= 3);

  if (filteredHeadings.length === 0) {
    return null;
  }

  return (
    <div className="p-6 pt-8">
      <h3 className="text-sm font-semibold text-gray-100 mb-4  flex items-center gap-2">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 6h16M4 12h16M4 18h7"
          />
        </svg>
        On This Page
      </h3>
      <ul className="space-y-2">
        {filteredHeadings.map((heading) => {
          const isActive = activeId === heading.slug;
          const indent = heading.level === 3 ? "ml-4" : "";

          return (
            <li key={heading.slug} className={indent} ref={isActive ? activeItemRef : null}>
              <a
                href={`#${heading.slug}`}
                onClick={(e) => handleClick(e, heading.slug)}
                title={heading.text}
                className={`flex items-center gap-1.5 text-sm py-1 border-l-2 pl-3 transition-colors ${
                  isActive
                    ? "border-blue-500 text-accent font-semibold"
                    : "border-divider text-muted hover:border-gray-500 hover:text-gray-200"
                }`}
              >
                <span className="flex-1 min-w-0 truncate">{heading.text}</span>
                {heading.callouts && heading.callouts.length > 0 && (
                  <span className="flex items-center gap-1 flex-shrink-0">
                    {heading.callouts.map((callout) => (
                      <CalloutIcon key={callout} type={callout} />
                    ))}
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
