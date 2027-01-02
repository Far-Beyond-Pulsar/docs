"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ZoomableMermaid.module.css";

const iconProps = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 17,
  height: 17,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

function StaticDiagram({ svg, width }) {
  return (
    <div className={styles.wrapper}>
      <div className={styles.controls}>
        <button type="button" className={styles.btn} aria-label="Zoom out">
          <svg {...iconProps}>
            <path d="M5 12h14" />
          </svg>
        </button>
        <button type="button" className={styles.btn} aria-label="Reset zoom">
          <svg {...iconProps}>
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
        <button type="button" className={styles.btn} aria-label="Zoom in">
          <svg {...iconProps}>
            <path d="M5 12h14M12 5v14" />
          </svg>
        </button>
        <button type="button" className={styles.btn} aria-label="Open diagram fullscreen">
          <svg {...iconProps}>
            <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
        <span className={styles.zoomLevel}>100%</span>
      </div>
      <div className={styles.viewport}>
        <div
          className={styles.content}
          style={{ width: width ? `${width}px` : "100%" }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  );
}

export default function MermaidDiagram({ svg, width }) {
  const ref = useRef(null);
  const [Viewer, setViewer] = useState(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let active = true;
    const load = () => {
      import("./ZoomableMermaid").then((module) => {
        if (active) setViewer(() => module.default);
      });
    };
    if (!("IntersectionObserver" in window)) {
      load();
      return () => {
        active = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        load();
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  if (Viewer) return <Viewer svg={svg} width={width} />;
  return (
    <div ref={ref}>
      <StaticDiagram svg={svg} width={width} />
    </div>
  );
}
