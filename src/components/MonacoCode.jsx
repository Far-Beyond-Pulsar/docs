"use client";

import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { useInView } from "react-intersection-observer";

// Monaco's own grammars leave most names plain, so the text is coloured with the
// same Prism tokens as the plain block, laid over a plain-text editor.
function colour(editor, tokens) {
  const model = editor.getModel();
  const decorations = [];
  let offset = 0;
  const walk = (node, classes) => {
    if (node.type === "text") {
      const start = model.getPositionAt(offset);
      offset += node.value.length;
      if (!classes) return;
      const end = model.getPositionAt(offset);
      decorations.push({
        range: { startLineNumber: start.lineNumber, startColumn: start.column, endLineNumber: end.lineNumber, endColumn: end.column },
        options: { inlineClassName: classes },
      });
      return;
    }
    const own = (node.properties?.className || []).map((name) => `syntax-${name}`).join(" ");
    node.children?.forEach((child) => walk(child, own || classes));
  };
  tokens.forEach((node) => walk(node, ""));
  editor.createDecorationsCollection(decorations);
}

function defineTheme(monaco) {
  monaco.editor.defineTheme("pulsar-docs", {
    base: "vs-dark",
    inherit: true,
    rules: [],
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
export default function MonacoCode({ tokens, code, showLineNumbers, label, children }) {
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
            language="plaintext"
            theme="pulsar-docs"
            beforeMount={defineTheme}
            loading={null}
            onMount={(editor) => {
              const fit = () => setHeight(editor.getContentHeight());
              editor.onDidContentSizeChange(fit);
              if (tokens) colour(editor, tokens);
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
