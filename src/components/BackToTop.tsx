"use client";

import React, { useState, useEffect } from "react";
import { ArrowUp } from "lucide-react";

export default function BackToTop() {
  const [isVisible, setIsVisible] = useState(false);
  const isVisibleRef = React.useRef(isVisible);
  React.useEffect(() => {
    isVisibleRef.current = isVisible;
  }, [isVisible]);

  useEffect(() => {
    const container: HTMLElement | null = document.querySelector("main");
    const toggleVisibility = () => {
      const scrollTop = container ? container.scrollTop : window.pageYOffset;
      const visible = isVisibleRef.current;
      if (scrollTop > 300 && !visible) {
        setIsVisible(true);
      } else if (scrollTop <= 300 && visible) {
        setIsVisible(false);
      }
    };

    const target = container || window;
    target.addEventListener("scroll", toggleVisibility);

    return () => {
      target.removeEventListener("scroll", toggleVisibility);
    };
  }, []);

  const scrollToTop = () => {
    const container = document.querySelector("main");
    (container || window).scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <>
      {isVisible && (
        <button
          onClick={scrollToTop}
          className="fixed right-4 bottom-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary/80"
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      )}
    </>
  );
}
