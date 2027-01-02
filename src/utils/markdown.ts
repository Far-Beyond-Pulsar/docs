import { readdir } from "node:fs/promises";
import path from "node:path";
import { VFile } from "vfile";
import { matter } from "vfile-matter";
import type { Page } from "../types/docs";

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

/** Split a page into its frontmatter and its text. */
export function parseFrontmatter(source: string) {
  const file = new VFile(source);
  matter(file, { strip: true });
  return { data: file.data.matter as Partial<Page>, content: String(file) };
}
