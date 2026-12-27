import React from "react";
import { refractor } from "refractor/all";
import CopyCodeButton from "./CopyCodeButton";
import MonacoCode from "./MonacoCode";

function renderToken(node, key) {
  if (node.type === "text") return node.value;
  return (
    <span key={key} className={(node.properties?.className || []).map(name => `syntax-${name}`).join(" ")}>
      {node.children?.map(renderToken)}
    </span>
  );
}

export default function CodeBlock({ language = "text", code, showLineNumbers = true }) {
  const tokens = refractor.registered(language) ? refractor.highlight(code, language).children : null;
  const highlighted = tokens ? tokens.map(renderToken) : code;
  const label = ({ rust: "Rust", wgsl: "WGSL", cpp: "C++", json: "JSON", toml: "TOML", text: "Plain text", plaintext: "Plain text" })[language] || language;
  return (
    <div className="docs-code-block">
      <div className="docs-code-toolbar">
        <span>{label}</span>
        <CopyCodeButton code={code} />
      </div>
      <MonacoCode tokens={tokens} code={code} showLineNumbers={showLineNumbers} label={label}>
        {showLineNumbers && (
          <div className="docs-code-line-numbers" aria-hidden="true">
            {code.split("\n").map((_, i) => <div key={i}>{i + 1}</div>)}
          </div>
        )}
        <pre><code className={"language-" + language}>{highlighted}</code></pre>
      </MonacoCode>
    </div>
  );
}
