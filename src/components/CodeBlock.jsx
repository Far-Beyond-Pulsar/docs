import React from "react";
import CopyCodeButton from "./CopyCodeButton";

export default function CodeBlock({
  language = "text",
  code,
  showLineNumbers = true,
  highlighted,
}) {
  const label =
    {
      rust: "Rust",
      wgsl: "WGSL",
      cpp: "C++",
      json: "JSON",
      toml: "TOML",
      text: "Plain text",
      plaintext: "Plain text",
    }[language] || language;
  return (
    <div className="docs-code-block">
      <div className="docs-code-toolbar">
        <span>{label}</span>
        <CopyCodeButton />
      </div>
      <section className="docs-code-scroll" tabIndex={0} aria-label={label + " code"}>
        {showLineNumbers && (
          <div className="docs-code-line-numbers" aria-hidden="true">
            {code.split("\n").map((_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        )}
        <pre>
          {highlighted === undefined ? (
            <code className={"language-" + language}>{code}</code>
          ) : (
            <code
              className={"language-" + language}
              dangerouslySetInnerHTML={{ __html: highlighted }}
            />
          )}
        </pre>
      </section>
    </div>
  );
}
