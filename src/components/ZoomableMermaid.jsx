'use client';

import React, { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import styles from './ZoomableMermaid.module.css';

import { mermaidConfig, styleMermaidSource } from './mermaidTheme';
import { Minus, Plus, RotateCcw, Maximize, X, Mouse } from 'lucide-react';

let renderQueue = Promise.resolve();

function queueMermaidRender(_id, callback) {
  renderQueue = renderQueue.then(callback, callback);
}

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

export default function ZoomableMermaid({ content, diagramKey, initialDiagram }) {
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const modalContainerRef = useRef(null);
  const modalContentRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showZoomHint, setShowZoomHint] = useState(false);
  const [svgContent, setSvgContent] = useState(initialDiagram?.svg || '');
  const [modalSvgContent, setModalSvgContent] = useState('');
  const [diagramWidth, setDiagramWidth] = useState(initialDiagram?.width || 0);
  const [modalDiagramWidth, setModalDiagramWidth] = useState(0);
  const diagramId = useRef(`mermaid-${Math.random().toString(36).substr(2, 9)}`);
  const modalDiagramId = useRef(`mermaid-modal-${Math.random().toString(36).substr(2, 9)}`);
  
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
    setScale(prev => Math.min(prev + ZOOM_STEP, MAX_SCALE));
  };

  const handleZoomOut = () => {
    setScale(prev => Math.max(prev - ZOOM_STEP, MIN_SCALE));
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
    if (!modalContentRef.current) return;
    
    const diagram = modalContentRef.current.querySelector('svg');
    if (!diagram) return;
    
    // Get the actual rendered SVG dimensions
    const { width, height } = diagram.viewBox.baseVal;
    if (!width || !height) return;
    
    // Get the modal viewport dimensions
    const modalWidth = window.innerWidth * 0.95 - 160; // 95vw - padding on both sides
    const modalHeight = window.innerHeight * 0.95 - 160; // 95vh - padding
    
    // Calculate scale to fit (with some breathing room)
    const scaleX = modalWidth / width;
    const scaleY = modalHeight / height;
    const optimalScale = Math.min(scaleX, scaleY) * 0.85; // 85% to give breathing room
    
    console.log('Auto-fitting:', { 
      modalWidth, 
      modalHeight, 
      svgWidth: width,
      svgHeight: height,
      optimalScale 
    });
    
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
        y: e.clientY + e.currentTarget.scrollTop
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
      setScale(prev => Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev + delta)));
    }
  };

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragStart, isFullscreen]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isFullscreen) {
        handleCloseFullscreen();
      }
    };

    if (isFullscreen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
      return () => {
        document.removeEventListener('keydown', handleEscape);
        document.body.style.overflow = '';
      };
    }
  }, [isFullscreen]);

  useEffect(() => {
    if (!mounted || initialDiagram || !content) return;
    let cancelled = false;
    const renderCallback = async () => {
      try {
        if (cancelled) return;
        const mermaid = (await import('mermaid')).default;
        
        // Ensure mermaid is initialized before rendering
        mermaid.initialize(mermaidConfig);
        
        console.log('Rendering diagram:', diagramKey || diagramId.current, 'with content length:', content.length);
        
        try {
          // Use mermaid.render() to get SVG
          const result = await mermaid.render(diagramId.current, styleMermaidSource(content));
          console.log('Render successful, setting SVG content');
          if (cancelled) return;
          setSvgContent(result.svg);
          const svg = new DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement;
          setDiagramWidth(Number(svg.getAttribute('viewBox')?.split(/\s+/)[2]) || 0);
        } catch (err) {
          console.error('Mermaid render error for', diagramKey || diagramId.current, err);
        }
      } catch (err) {
        console.error('Failed to load mermaid:', err);
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      queueMermaidRender(diagramId.current, renderCallback);
    }, { rootMargin: "400px" });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [content, mounted, diagramKey, initialDiagram]);

  // The fullscreen viewer reuses the already rendered SVG.
  useEffect(() => {
    if (!isFullscreen || !svgContent) return;
    const original = initialDiagram?.id || diagramId.current;
    setModalSvgContent(svgContent.replaceAll(original, modalDiagramId.current));
    setModalDiagramWidth(diagramWidth);
  }, [svgContent, diagramWidth, isFullscreen, initialDiagram]);

  // Auto-fit when modal opens and diagram is rendered
  useEffect(() => {
    if (isFullscreen) {
      let attempts = 0;
      const maxAttempts = 20;
      
      const checkAndFit = setInterval(() => {
        attempts++;
        const svg = modalContentRef.current?.querySelector('svg');
        
        if (svg) {
          console.log('SVG found in modal, auto-fitting...');
          // Wait a bit more to ensure SVG is fully rendered
          setTimeout(() => {
            autoFitToModal();
          }, 150);
          clearInterval(checkAndFit);
        } else if (attempts >= maxAttempts) {
          console.log('Failed to find SVG after', maxAttempts, 'attempts');
          clearInterval(checkAndFit);
        }
      }, 100);
      
      return () => clearInterval(checkAndFit);
    }
  }, [isFullscreen, modalSvgContent]);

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
            title="Zoom Out (Ctrl+Scroll)" aria-label="Zoom out"
          >
            <Minus size={18} />
          </button>
          <button
            onClick={handleReset}
            className={styles.btn}
            title="Reset Zoom" aria-label="Reset zoom"
          >
            <RotateCcw size={17} />
          </button>
          <button
            onClick={handleZoomIn}
            className={styles.btn}
            title="Zoom In (Ctrl+Scroll)" aria-label="Zoom in"
          >
            <Plus size={18} />
          </button>
          <button
            onClick={handleFullscreen}
            className={styles.btn}
            title="Fullscreen" aria-label="Open diagram fullscreen"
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
          style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        >
          <div
            ref={contentRef}
            className={styles.content}
            style={{
              width: diagramWidth ? `${diagramWidth * scale}px` : '100%'
            }}
            dangerouslySetInnerHTML={{ __html: svgContent }}
          />
        </div>
      </div>

      {mounted && isFullscreen && createPortal(
        <div className={styles.modalOverlay} onClick={handleCloseFullscreen}>
          <div role="dialog" aria-modal="true" aria-label="Fullscreen diagram" className={styles.modal} onClick={(e) => e.stopPropagation()}>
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
                title="Zoom Out (Ctrl+Scroll)" aria-label="Zoom out"
              >
                <Minus size={18} />
              </button>
              <button
                onClick={handleReset}
                className={styles.btn}
                title="Reset Zoom" aria-label="Reset zoom"
              >
                <RotateCcw size={17} />
              </button>
              <button
                onClick={handleZoomIn}
                className={styles.btn}
                title="Zoom In (Ctrl+Scroll)" aria-label="Zoom in"
              >
                <Plus size={18} />
              </button>
              <button
                onClick={handleCloseFullscreen}
                className={`${styles.btn} ${styles.closeBtn}`}
                title="Close (Esc)" aria-label="Close fullscreen"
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
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            >
              <div
                ref={modalContentRef}
                className={styles.content}
                style={{
                  width: modalDiagramWidth ? `${modalDiagramWidth * scale}px` : '100%'
                }}
                dangerouslySetInnerHTML={{ __html: modalSvgContent }}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
