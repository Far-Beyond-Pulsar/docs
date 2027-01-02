"use client";

import { useEffect, useRef } from "react";
import { ArrowUp } from "lucide-react";

export default function BackToTop() {
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>(".docs-main");
    const update = () => {
      const top = main ? main.scrollTop : window.scrollY;
      ref.current?.setAttribute("data-visible", top > 300 ? "true" : "false");
    };
    update();
    const target: HTMLElement | Window = main ?? window;
    target.addEventListener("scroll", update, { passive: true });
    return () => target.removeEventListener("scroll", update);
  }, []);

  return (
    <a
      ref={ref}
      href="#top"
      className="back-to-top fixed bottom-4 right-4 z-40 w-12 h-12 flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg transition-colors"
      aria-label="Back to top"
      title="Back to top"
    >
      <ArrowUp className="w-5 h-5" />
    </a>
  );
}
