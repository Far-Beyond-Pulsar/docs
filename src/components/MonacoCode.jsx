"use client";

import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { useInView } from "react-intersection-observer";

// Monaco has no TOML grammar; its INI grammar reads TOML well enough.
const LANGUAGES = { toml: "ini", bash: "shell", sh: "shell", text: "plaintext" };

function defineTheme(monaco) {
  monaco.editor.defineTheme("pulsar-docs", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "8b949e", fontStyle: "italic" },
      { token: "keyword", foreground: "ff9b96" },
      { token: "string", foreground: "a5d6ff" },
      { token: "number", foreground: "79c0ff" },
      { token: "type", foreground: "d2a8ff" },
    ],
    colors: { "editor.background": "#00000000" },
  });
}

// The accessibility panel changes text size and font with classes on <html>.
function readFont(element) {
  const style = getComputedStyle(element);
  const fontSize = parseFloat(style.fontSize) || 14;
  return { fontSize, fontFamily: style.fontFamily, lineHeight: Math.round(fontSize * 1.65) };
}

/**
 * A read-only Monaco editor as tall as its code. `children` is the plain
 * highlighted block, shown until the editor is ready.
 */
export default function MonacoCode({ language, code, showLineNumbers, label, children }) {
  const { ref, inView } = useInView({ rootMargin: "600px 0px", triggerOnce: true });
  const [element, setElement] = useState(null);
  const [font, setFont] = useState(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (!element || !inView) return;
    const update = () => setFont(readFont(element));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [element, inView]);

  return (
    <div ref={ref}>
      <div ref={setElement} className="docs-code-scroll" hidden={height > 0} tabIndex={0} role="region" aria-label={label + " code"}>
        {children}
      </div>
      {font && (
        <div className="docs-code-monaco" style={{ height, overflow: "hidden" }}>
          <Editor
            height={height || 1}
            value={code}
            language={LANGUAGES[language] || language}
            theme="pulsar-docs"
            beforeMount={defineTheme}
            loading={null}
            onMount={(editor) => {
              const fit = () => setHeight(editor.getContentHeight());
              editor.onDidContentSizeChange(fit);
              fit();
            }}
            options={{
              ...font,
              readOnly: true,
              domReadOnly: true,
              ariaLabel: label + " code, read only",
              lineNumbers: showLineNumbers ? "on" : "off",
              lineNumbersMinChars: 3,
              lineDecorationsWidth: showLineNumbers ? 12 : 16,
              glyphMargin: false,
              folding: false,
              minimap: { enabled: false },
              padding: { top: 14, bottom: 14 },
              scrollBeyondLastLine: false,
              scrollbar: { vertical: "hidden", alwaysConsumeMouseWheel: false },
              overviewRulerLanes: 0,
              renderLineHighlight: "none",
              stickyScroll: { enabled: false },
              unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false },
              contextmenu: false,
              bracketPairColorization: { enabled: false },
              guides: { indentation: false, bracketPairs: false },
              automaticLayout: true,
            }}
          />
        </div>
      )}
    </div>
  );
}
