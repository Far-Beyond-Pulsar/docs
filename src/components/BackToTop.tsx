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
          className="fixed bottom-4 right-4 z-40 w-12 h-12 flex items-center justify-center bg-primary hover:bg-primary/80 text-primary-foreground rounded-full shadow-lg transition-colors"
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}
    </>
  );
}
