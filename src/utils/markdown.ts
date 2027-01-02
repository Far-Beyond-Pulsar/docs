import { readdir } from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;
const EXCERPT_SEPARATOR = "<!-- excerpt -->";

/** Every page under `dir`, without hidden folders and those that start with `_`. */
export async function listMarkdownFiles(dir: string) {
  const names = await readdir(dir, { recursive: true });
  return names
    .map((name) => name.replaceAll("\\", "/"))
    .filter((name) => name.endsWith(".md") && !/(^|\/)[._]/.test(name))
    .sort()
    .map((relativePath) => ({
      fullPath: path.join(dir, relativePath),
      relativePath,
      fileName: path.basename(relativePath),
    }));
}

/** Split a page into its frontmatter data, body and excerpt. */
export function parseFrontmatter(source: string) {
  const text = source.replace(/^\uFEFF/, "");
  const match = FRONTMATTER.exec(text);
  const content = text.slice(match?.[0].length ?? 0);
  const data: Record<string, unknown> = parse(match?.[1] ?? "", { schema: "yaml-1.1" }) ?? {};
  const excerptAt = content.indexOf(EXCERPT_SEPARATOR);
  return { data, content, excerpt: content.slice(0, Math.max(0, excerptAt)) };
}
