import { bundledLanguages, codeToHtml } from "shiki";
import CopyCodeButton from "./CopyCodeButton";

async function highlight(code, language) {
  const html = await codeToHtml(code, {
    lang: language in bundledLanguages ? language : "text",
    theme: "github-dark-default",
    structure: "inline",
    mergeSameStyleTokens: true,
    colorReplacements: { "#f0f6fc": "inherit", "#ff7b72": "#ff9b96", "#9198a1": "#8b949e" },
  });
  return html.replaceAll("<br>", "\n");
}

export default async function CodeBlock({ language = "text", code, showLineNumbers = true }) {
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
        <CopyCodeButton code={code} />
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
          <code dangerouslySetInnerHTML={{ __html: await highlight(code, language) }} />
        </pre>
      </section>
    </div>
  );
}
