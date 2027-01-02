import fs from "node:fs";
import path from "node:path";
import React from "react";
import ReactMarkdown from "react-markdown";
import Link from "next/link";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkGithubBlockquoteAlert from "remark-github-blockquote-alert";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeKatex from "rehype-katex";
import { customSchema } from "./markdown-schema";
import { generateSlug } from "@/utils/extract-headings";
import { docRoute } from "@/utils/doc-routes";
import { refractor } from "refractor/all";
import { render } from "pele";
import { styleMermaidSource } from "./mermaidTheme";
import { interMeasurer } from "./interMetrics";
import ZoomableMermaid from "./ZoomableMermaid";
import CodeBlock from "./CodeBlock";
import DirTree from "./DirTree";
import MathZoom from "./MarkdownInteractions";
import "katex/dist/katex.min.css";
import "./markdown.css";

function renderToken(node, key) {
  if (node.type === "text") return node.value;
  return (
    <span
      key={key}
      className={(node.properties?.className || []).map((name) => `syntax-${name}`).join(" ")}
    >
      {node.children?.map(renderToken)}
    </span>
  );
}

const imageSizes = new Map();

function imageSize(src) {
  if (typeof src !== "string" || imageSizes.has(src)) return imageSizes.get(src);
  const match = /\/assets\/([^?#]+)/.exec(src);
  let size = null;
  if (match) {
    try {
      const data = fs.readFileSync(
        path.join(process.cwd(), "public/assets", decodeURIComponent(match[1])),
      );
      if (data.toString("ascii", 1, 4) === "PNG") {
        size = { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
      } else if (
        data.toString("ascii", 0, 4) === "RIFF" &&
        data.toString("ascii", 8, 12) === "WEBP"
      ) {
        const chunk = data.toString("ascii", 12, 16);
        if (chunk === "VP8X") {
          size = { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
        } else if (chunk === "VP8 ") {
          size = { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
        } else if (chunk === "VP8L") {
          const bits = data.readUInt32LE(21);
          size = { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
        }
      }
    } catch {
      size = null;
    }
  }
  imageSizes.set(src, size);
  return size;
}

function plainText(node) {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(plainText).join("");
  return node?.value ?? plainText(node?.children ?? node?.props?.children ?? "");
}

// Convert authored ::: callouts before HTML is emitted.
function rehypeContainers() {
  function element(tagName, className, children) {
    return { type: "element", tagName, properties: { className: className.split(" ") }, children };
  }
  function visit(node) {
    if (!node.children) return;
    const children = node.children;
    for (let i = 0; i < children.length; i++) {
      const start = children[i];
      const match =
        start.tagName === "p" &&
        plainText(start)
          .trim()
          .match(/^:::\s*([a-zA-Z0-9_-]+)$/);
      if (!match) continue;
      const end = children.findIndex(
        (item, index) => index > i && item.tagName === "p" && plainText(item).trim() === ":::",
      );
      if (end < 0) continue;
      const type = match[1];
      const title = type.charAt(0).toUpperCase() + type.slice(1);
      const body = children.slice(i + 1, end);
      children.splice(
        i,
        end - i + 1,
        element("div", "custom-block custom-block-" + type, [
          element("div", "custom-block-title", [{ type: "text", value: title }]),
          element("div", "custom-block-content", body),
        ]),
      );
    }
    children.forEach(visit);
  }
  return visit;
}

function rehypeMathZoom() {
  function visit(node) {
    if (!node.children) return;
    node.children = node.children.map((child) => {
      const classes = child.properties?.className || [];
      if (child.tagName === "span" && classes.includes("katex-display")) {
        return { type: "element", tagName: "math-zoom", properties: {}, children: [child] };
      }
      visit(child);
      return child;
    });
  }
  return visit;
}

/** @param {{ content: string, pathname: string, sourceFile?: string, headings?: Array<{position: number, slug: string}> }} props */
export default function Markdown({ content, pathname, sourceFile, headings = [] }) {
  const byPosition = new Map(headings.map((heading) => [heading.position, heading.slug]));
  const components = {
    "math-zoom": ({ children }) => <MathZoom>{children}</MathZoom>,
    img({ node, src, alt, ...props }) {
      const size = imageSize(src);
      return (
        <img
          src={src}
          alt={alt || ""}
          {...props}
          loading="lazy"
          decoding="async"
          width={size?.width ?? props.width}
          height={size?.height ?? props.height}
        />
      );
    },
    a({ node, href, children, ...props }) {
      if (!href || href.startsWith("#") || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href))
        return (
          <a href={href} {...props}>
            {children}
          </a>
        );
      const url = new URL(href, "https://docs.local" + pathname);
      const resolved = url.pathname + url.search + url.hash;
      if (/\.(?:png|jpg|jpeg|svg|webp|pdf|zip|rs|toml|json)$/i.test(url.pathname))
        return (
          <a href={href} {...props}>
            {children}
          </a>
        );
      return (
        <Link href={docRoute(resolved.replace(/\.md(?=[?#]|$)/, ""))} {...props}>
          {children}
        </Link>
      );
    },
    pre({ node, children, ...props }) {
      const child = React.Children.toArray(children)[0];
      if (!React.isValidElement(child)) return <pre {...props}>{children}</pre>;
      const language = /language-([\w+-]+)/.exec(child.props.className || "")?.[1] || "text";
      const code = String(child.props.children ?? "").replace(/\n$/, "");
      if (language === "mermaid") {
        let diagram;
        try {
          diagram = render(styleMermaidSource(code), { measurer: interMeasurer });
        } catch (error) {
          throw new Error(`Invalid Mermaid diagram in ${sourceFile || pathname}: ${error.message}`);
        }
        return <ZoomableMermaid svg={diagram.svg} width={diagram.width} />;
      }
      if (language === "dirtree") return <DirTree content={code} />;
      const tokens = refractor.registered(language)
        ? refractor.highlight(code, language).children
        : null;
      return (
        <CodeBlock
          language={language}
          code={code}
          highlighted={tokens ? tokens.map(renderToken) : code}
          showLineNumbers={!["text", "plaintext", "markdown"].includes(language)}
        />
      );
    },
    table({ node, children, ...props }) {
      return (
        <div
          className="doc-table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Documentation table"
        >
          <table {...props}>{children}</table>
        </div>
      );
    },
    code({ node, className, children, ...props }) {
      return (
        <code className={`${className || ""} inline-code`} {...props}>
          {children}
        </code>
      );
    },
  };
  for (const tag of ["h1", "h2", "h3", "h4", "h5", "h6"]) {
    components[tag] = ({ node, children, ...props }) => {
      const id = byPosition.get(node?.position?.start?.offset) || generateSlug(plainText(children));
      return React.createElement(tag, { ...props, id }, children);
    };
  }
  return (
    <div className="markdown-content dark-theme">
      <ReactMarkdown
        remarkPlugins={[
          remarkGfm,
          [remarkMath, { singleDollarTextMath: false }],
          remarkGithubBlockquoteAlert,
        ]}
        rehypePlugins={[
          rehypeRaw,
          [rehypeSanitize, customSchema],
          rehypeContainers,
          rehypeKatex,
          rehypeMathZoom,
        ]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
