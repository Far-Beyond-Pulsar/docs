"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyCodeButton() {
  const [copied, setCopied] = useState(false);
  async function copy(event) {
    const code = event.currentTarget
      .closest(".docs-code-block")
      ?.querySelector("code")?.textContent;
    await navigator.clipboard.writeText(code ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" className="docs-copy-button" onClick={copy} aria-label="Copy code">
      {copied ? <Check size={15} /> : <Copy size={15} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
