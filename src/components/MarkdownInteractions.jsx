"use client";

import { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

export default function MathZoom({ children }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <span className={`katex-zoom-wrapper${expanded ? " katex-zoom-expanded" : ""}`}>
      <span className="katex-zoom-scroller">{children}</span>
      <button
        type="button"
        className="katex-zoom-btn"
        onClick={() => setExpanded((value) => !value)}
        aria-label={expanded ? "Collapse math" : "Expand math"}
        aria-expanded={expanded}
      >
        {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
    </span>
  );
}
