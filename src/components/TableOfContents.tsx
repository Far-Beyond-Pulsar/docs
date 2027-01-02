"use client";

import React, { useState, useEffect } from "react";

interface Heading {
  level: number;
  text: string;
  slug: string;
}

interface TableOfContentsProps {
  headings: Heading[];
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
      <h3 className="text-sm font-semibold text-foreground mb-4  flex items-center gap-2">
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
                    ? "border-primary text-primary font-semibold"
                    : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
                }`}
              >
                <span className="flex-1 min-w-0 truncate">{heading.text}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
