import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

const THEME = "github-dark";
const LANGUAGES = [
  "rust",
  "bash",
  "json",
  "toml",
  "wgsl",
  "powershell",
  "typescript",
  "yaml",
  "sql",
  "python",
];
const CLASS_FOR_COLOR = {
  "#6A737D": "s1",
  "#F97583": "s2",
  "#B392F0": "s3",
  "#79B8FF": "s4",
  "#9ECBFF": "s5",
  "#85E89D": "s6",
  "#FFAB70": "s7",
  "#FDAEB7": "s8",
};

let highlighterPromise;
let loadedLanguages;

export function loadHighlighter() {
  highlighterPromise ??= createHighlighter({
    themes: [THEME],
    langs: LANGUAGES,
    engine: createJavaScriptRegexEngine(),
  }).then((highlighter) => {
    loadedLanguages = new Set(highlighter.getLoadedLanguages());
    return highlighter;
  });
  return highlighterPromise;
}

const escapeHtml = (text) =>
  text.replace(/[&<>]/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    return "&gt;";
  });

export function highlight(highlighter, code, language) {
  if (!language || !loadedLanguages?.has(language)) return escapeHtml(code);

  const pieces = [];
  for (const line of highlighter.codeToTokensBase(code, { lang: language, theme: THEME })) {
    for (const token of line) {
      if (!token.content.trim()) continue;
      const end = token.offset + token.content.length;
      const className = CLASS_FOR_COLOR[token.color] ?? null;
      const last = pieces.at(-1);
      if (
        last &&
        last.className === className &&
        /^\s*$/.test(code.slice(last.end, token.offset))
      ) {
        last.end = end;
      } else {
        pieces.push({ start: token.offset, end, className });
      }
    }
  }

  let html = "";
  let at = 0;
  for (const piece of pieces) {
    if (piece.start > at) html += escapeHtml(code.slice(at, piece.start));
    const text = escapeHtml(code.slice(piece.start, piece.end));
    html += piece.className ? `<span class=${piece.className}>${text}</span>` : text;
    at = piece.end;
  }
  if (at < code.length) html += escapeHtml(code.slice(at));
  return html;
}
