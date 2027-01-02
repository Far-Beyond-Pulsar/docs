"use client";

import React, { useState, useEffect } from "react";
import { X } from "lucide-react";
import CodeBlock from "./CodeBlock";

const FilePreviewModal = React.memo(function FilePreviewModal({
  fileUrl,
  fileName,
  onClose,
  zIndex,
  onBringToFront,
  initialPosition,
}) {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Prepend basePath if it exists
    const basePath = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
    const fullUrl = basePath + fileUrl;

    // Fetch file content
    console.log("Fetching file from URL:", fullUrl);
    fetch(fullUrl)
      .then((res) => {
        console.log("Fetch response:", res.status, res.statusText);
        if (!res.ok) throw new Error(`Failed to load file: ${res.status}`);
        return res.text();
      })
      .then((text) => {
        console.log("File loaded successfully, length:", text.length);
        setContent(text);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Fetch error:", err);
        setError(err.message);
        setLoading(false);
      });
  }, [fileUrl]);

  // Detect language from file extension
  const getLanguage = (filename) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    const langMap = {
      js: "javascript",
      jsx: "javascript",
      ts: "typescript",
      tsx: "typescript",
      py: "python",
      rs: "rust",
      go: "go",
      java: "java",
      c: "c",
      cpp: "cpp",
      h: "c",
      hpp: "cpp",
      cs: "csharp",
      php: "php",
      rb: "ruby",
      swift: "swift",
      kt: "kotlin",
      html: "html",
      css: "css",
      scss: "scss",
      json: "json",
      xml: "xml",
      yaml: "yaml",
      yml: "yaml",
      md: "markdown",
      sql: "sql",
      sh: "shell",
      bash: "shell",
      toml: "toml",
      lua: "lua",
    };
    return langMap[ext] || "plaintext";
  };

  return (
    <dialog
      open
      aria-label={`File preview: ${fileName}`}
      onMouseDown={onBringToFront}
      style={{
        zIndex: zIndex,
        position: "fixed",
        left: initialPosition?.x ?? 100,
        top: initialPosition?.y ?? 100,
        margin: 0,
        padding: 0,
        width: "min(800px, calc(100vw - 2rem))",
        height: "min(600px, calc(100vh - 2rem))",
        minWidth: 400,
        minHeight: 300,
        maxWidth: "calc(100vw - 1rem)",
        maxHeight: "calc(100vh - 1rem)",
        resize: "both",
        overflow: "hidden",
        backgroundColor: "#1e1e1e",
        border: "1px solid #3c3c3c",
        borderRadius: "8px",
        boxShadow: "0 8px 32px rgba(0, 0, 0, 0.4)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header */}
      <div
        className="modal-header"
        style={{
          padding: "12px 16px",
          backgroundColor: "#252526",
          borderBottom: "1px solid #3c3c3c",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          userSelect: "none",
        }}
      >
        <span style={{ color: "#cccccc", fontSize: "14px", fontWeight: "500" }}>{fileName}</span>
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: "#cccccc",
            cursor: "pointer",
            padding: "4px",
            display: "flex",
            alignItems: "center",
            borderRadius: "4px",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#3c3c3c")}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
        >
          <X size={18} />
        </button>
      </div>

      {/* Content */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          position: "relative",
        }}
      >
        {loading && (
          <div
            style={{
              padding: "20px",
              color: "#cccccc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            Loading...
          </div>
        )}
        {error && (
          <div
            style={{
              padding: "20px",
              color: "#f48771",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            Error: {error}
          </div>
        )}
        {!loading && !error && <CodeBlock language={getLanguage(fileName)} code={content} />}
      </div>
    </dialog>
  );
});

export default FilePreviewModal;
