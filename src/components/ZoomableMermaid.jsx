"use client";

import React, { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import styles from "./ZoomableMermaid.module.css";

import { Minus, Plus, RotateCcw, Maximize, X, Mouse } from "lucide-react";

const ZOOM_HINT_KEY = "pulsar-docs-mermaid-zoom-hint-until";
const ZOOM_HINT_EVENT = "pulsar-docs-mermaid-zoom-learned";
const ZOOM_HINT_DURATION = 24 * 60 * 60 * 1000;
let zoomHintUntil = 0;

function getZoomHintUntil() {
  try {
    return Math.max(zoomHintUntil, Number(localStorage.getItem(ZOOM_HINT_KEY)) || 0);
  } catch {
    return zoomHintUntil;
  }
}

export default function ZoomableMermaid({ svg, width }) {
  const containerRef = useRef(null);
  const modalContainerRef = useRef(null);
  const modalContentRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showZoomHint, setShowZoomHint] = useState(false);

  const MIN_SCALE = 0.1;
  const MAX_SCALE = 10;
  const ZOOM_STEP = 0.25;

  useEffect(() => {
    setMounted(true);
    let timer;
    const updateHint = () => {
      clearTimeout(timer);
      const remaining = getZoomHintUntil() - Date.now();
      setShowZoomHint(remaining <= 0);
      if (remaining > 0) timer = setTimeout(updateHint, remaining);
    };
    updateHint();
    window.addEventListener(ZOOM_HINT_EVENT, updateHint);
    window.addEventListener("storage", updateHint);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(ZOOM_HINT_EVENT, updateHint);
      window.removeEventListener("storage", updateHint);
    };
  }, []);

  const handleZoomIn = () => {
    setScale((prev) => Math.min(prev + ZOOM_STEP, MAX_SCALE));
  };

  const handleZoomOut = () => {
    setScale((prev) => Math.max(prev - ZOOM_STEP, MIN_SCALE));
  };

  const handleReset = () => {
    setScale(1);
    const viewport = isFullscreen ? modalContainerRef.current : containerRef.current;
    viewport?.scrollTo(0, 0);
  };

  const handleFullscreen = () => {
    setIsFullscreen(true);
  };

  const autoFitToModal = () => {
    const diagram = modalContentRef.current?.querySelector("svg");
    if (!diagram) return;

    const { width: diagramWidth, height: diagramHeight } = diagram.viewBox.baseVal;
    if (!diagramWidth || !diagramHeight) return;

    const modalWidth = window.innerWidth * 0.95 - 160;
    const modalHeight = window.innerHeight * 0.95 - 160;
    const optimalScale = Math.min(modalWidth / diagramWidth, modalHeight / diagramHeight) * 0.85;

    setScale(Math.max(MIN_SCALE, Math.min(MAX_SCALE, optimalScale)));
  };

  const handleCloseFullscreen = () => {
    setIsFullscreen(false);
    setScale(1);
  };

  const handleMouseDown = (e) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({
        x: e.clientX + e.currentTarget.scrollLeft,
        y: e.clientY + e.currentTarget.scrollTop,
      });
      e.preventDefault();
    }
  };

  const handleMouseMove = (e) => {
    if (isDragging) {
      const viewport = isFullscreen ? modalContainerRef.current : containerRef.current;
      if (viewport) {
        viewport.scrollLeft = dragStart.x - e.clientX;
        viewport.scrollTop = dragStart.y - e.clientY;
      }
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (getZoomHintUntil() <= Date.now()) {
        zoomHintUntil = Date.now() + ZOOM_HINT_DURATION;
        try {
          localStorage.setItem(ZOOM_HINT_KEY, String(zoomHintUntil));
        } catch {
          // The in-memory expiry still applies if browser storage is unavailable.
        }
        window.dispatchEvent(new Event(ZOOM_HINT_EVENT));
      }
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      setScale((prev) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev + delta)));
    }
  };

  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, dragStart, isFullscreen]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape" && isFullscreen) {
        handleCloseFullscreen();
      }
    };

    if (isFullscreen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
      return () => {
        document.removeEventListener("keydown", handleEscape);
        document.body.style.overflow = "";
      };
    }
  }, [isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const frame = requestAnimationFrame(autoFitToModal);
    return () => cancelAnimationFrame(frame);
  }, [isFullscreen]);

  return (
    <>
      <div className={styles.wrapper}>
        {showZoomHint && (
          <div className={styles.zoomHint} aria-hidden="true">
            <Mouse size={18} strokeWidth={1.5} />
            <span>Ctrl + scroll to zoom</span>
          </div>
        )}
        <div className={styles.controls}>
          <button
            onClick={handleZoomOut}
            className={styles.btn}
            title="Zoom Out (Ctrl+Scroll)"
            aria-label="Zoom out"
          >
            <Minus size={18} />
          </button>
          <button
            onClick={handleReset}
            className={styles.btn}
            title="Reset Zoom"
            aria-label="Reset zoom"
          >
            <RotateCcw size={17} />
          </button>
          <button
            onClick={handleZoomIn}
            className={styles.btn}
            title="Zoom In (Ctrl+Scroll)"
            aria-label="Zoom in"
          >
            <Plus size={18} />
          </button>
          <button
            onClick={handleFullscreen}
            className={styles.btn}
            title="Fullscreen"
            aria-label="Open diagram fullscreen"
          >
            <Maximize size={17} />
          </button>
          <span className={styles.zoomLevel}>{Math.round(scale * 100)}%</span>
        </div>

        <div
          ref={containerRef}
          className={styles.viewport}
          onMouseDown={handleMouseDown}
          onWheel={handleWheel}
          style={{ cursor: isDragging ? "grabbing" : "grab" }}
        >
          <div
            className={styles.content}
            style={{ width: width ? `${width * scale}px` : "100%" }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      </div>

      {mounted &&
        isFullscreen &&
        createPortal(
          <div className={styles.modalOverlay} onClick={handleCloseFullscreen}>
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Fullscreen diagram"
              className={styles.modal}
              onClick={(e) => e.stopPropagation()}
            >
              {showZoomHint && (
                <div className={styles.zoomHint} aria-hidden="true">
                  <Mouse size={18} strokeWidth={1.5} />
                  <span>Ctrl + scroll to zoom</span>
                </div>
              )}
              <div className={styles.modalControls}>
                <button
                  onClick={handleZoomOut}
                  className={styles.btn}
                  title="Zoom Out (Ctrl+Scroll)"
                  aria-label="Zoom out"
                >
                  <Minus size={18} />
                </button>
                <button
                  onClick={handleReset}
                  className={styles.btn}
                  title="Reset Zoom"
                  aria-label="Reset zoom"
                >
                  <RotateCcw size={17} />
                </button>
                <button
                  onClick={handleZoomIn}
                  className={styles.btn}
                  title="Zoom In (Ctrl+Scroll)"
                  aria-label="Zoom in"
                >
                  <Plus size={18} />
                </button>
                <button
                  onClick={handleCloseFullscreen}
                  className={`${styles.btn} ${styles.closeBtn}`}
                  title="Close (Esc)"
                  aria-label="Close fullscreen"
                >
                  <X size={18} />
                </button>
                <span className={styles.zoomLevel}>{Math.round(scale * 100)}%</span>
              </div>

              <div
                ref={modalContainerRef}
                className={styles.modalViewport}
                onMouseDown={handleMouseDown}
                onWheel={handleWheel}
                style={{ cursor: isDragging ? "grabbing" : "grab" }}
              >
                <div
                  ref={modalContentRef}
                  className={styles.content}
                  style={{ width: width ? `${width * scale}px` : "100%" }}
                  dangerouslySetInnerHTML={{ __html: svg }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
