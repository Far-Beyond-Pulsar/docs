// src/utils/docs.ts
import fs from "fs/promises";
import type { ReactNode } from "react";
import { isDevDoc } from "./audience";
import path from "path";
import { listMarkdownFiles, parseFrontmatter } from "./markdown";

interface PageHeader {
  title?: string;
  description?: string;
  category?: string;
  position?: number;
  order?: number;
  icon?: string;
  lastUpdated?: string;
  collapsed?: boolean;
  tags?: string[];
  related?: string[];
  excerpt?: string;
  date?: string;
}

export interface Page {
  title: string;
  description: string;
  category: string;
  position?: number;
  order: number;
  icon?: string;
  lastUpdated: string;
  collapsed?: boolean;
  tags: string[];
  related: string[];
  excerpt: string;
  date: string;
  slug: string;
  path: string[];
  sourceFile: string;
  content: string;
  readingTime: number;
}

export interface RelatedPage {
  slug: string;
  title: string;
  description: string;
  relevance: number;
}

export interface NavigationEntry {
  title: string;
  slug: string;
  icon?: ReactNode;
  description?: string;
  order?: number;
  collapsed?: boolean;
  path?: string;
  type?: "page" | "category";
  children?: NavigationEntry[];
  indexPage?: { title: string; slug: string; path: string; icon?: ReactNode };
}

export interface NavigationStructure {
  navigation: NavigationEntry[];
  lastGenerated?: string | null;
  version?: string;
}

interface RelatedSource {
  slug: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
}

interface ParsedPath {
  pathArray: string[];
  filePath: string;
  category: string;
  slug: string;
  isIndex: boolean;
}

const docsDirectory = path.join(process.cwd(), "public/docs");

const HEADER_FIELDS = new Set(
  "title description category position order icon lastUpdated collapsed tags related excerpt date".split(
    " ",
  ),
);

function readHeader(raw: unknown): PageHeader {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("page header must be a mapping");
  }
  const data: Record<string, unknown> = { ...raw };
  for (const key of Object.keys(data)) {
    if (!HEADER_FIELDS.has(key)) throw new Error(`unknown page header field "${key}"`);
  }
  if (typeof data.title !== "string" || typeof data.description !== "string") {
    throw new Error("page header needs title and description");
  }
  return data as unknown as PageHeader;
}

/**
 * Parse doc path from array to string parts
 * @param {string|Array<string>} pathInput - Path as array or string
 * @returns {Object} Parsed path information
 */
function parsePath(pathInput: string | string[]): ParsedPath {
  let pathArray: string[];

  if (Array.isArray(pathInput)) {
    pathArray = pathInput;
  } else if (typeof pathInput === "string") {
    pathArray = pathInput.split("/").filter(Boolean);
  } else {
    pathArray = [];
  }

  // Handle index files
  const fileName = pathArray[pathArray.length - 1];
  const isIndex = fileName === "index" || !fileName;

  // Build file path
  const filePath = isIndex
    ? path.join(docsDirectory, ...pathArray.slice(0, -1), "index.md")
    : path.join(docsDirectory, ...pathArray) + ".md";

  // Build category path
  const category = isIndex ? pathArray.slice(0, -1).join("/") : pathArray.slice(0, -1).join("/");

  return {
    pathArray,
    filePath,
    category,
    slug: pathArray.join("/"),
    isIndex,
  };
}

/**
 * Get a documentation page by its path
 * @param {string|Array<string>} pathInput - Path array like ['getting-started', 'installation', 'windows']
 * @returns {Promise<Object|null>} Doc data or null if not found
 */
export async function getDocByPath(pathInput: string | string[]): Promise<Page | null> {
  try {
    const { filePath, category, slug, pathArray } = parsePath(pathInput);

    // Check if file exists
    try {
      await fs.access(filePath);
    } catch {
      // Try without .md extension if it's a directory with index
      const indexPath = path.join(docsDirectory, ...pathArray, "index.md");
      try {
        await fs.access(indexPath);
        return getDocByPath([...pathArray, "index"]);
      } catch {
        return null;
      }
    }

    // Read and parse the file
    const fileContents = await fs.readFile(filePath, "utf8");
    const { data, content } = parseFrontmatter(fileContents);
    const header = readHeader(data);

    // Generate excerpt if not explicitly provided
    let docExcerpt = header.excerpt || header.description;
    if (!docExcerpt) {
      // Take first paragraph or first 200 chars
      const firstPara = content.split("\n\n")[0];
      docExcerpt = (firstPara || content).slice(0, 200).trim() + "...";
    }

    // Calculate reading time (average 200 words per minute)
    const wordCount = content.split(/\s+/).length;
    const readingTime = Math.ceil(wordCount / 200);

    // Get file stats for timestamps
    const stats = await fs.stat(filePath);

    return {
      ...header, // Include all frontmatter data
      slug,
      path: pathArray,
      sourceFile: path.relative(process.cwd(), filePath),
      category: header.category ?? category,
      content,
      title: header.title ?? "Untitled",
      description: header.description ?? docExcerpt,
      date: header.date ?? stats.birthtime.toISOString(),
      lastUpdated: header.lastUpdated ?? stats.mtime.toISOString(),
      tags: header.tags ?? [],
      excerpt: header.excerpt ?? docExcerpt,
      readingTime,
      order: header.order ?? 999,
      related: header.related ?? [],
    };
  } catch (error) {
    console.error(`Error getting doc for path ${pathInput}:`, error);
    return null;
  }
}

/**
 * Get all docs in a specific category
 * @param {string} category - Category path like 'getting-started' or 'getting-started/installation'
 * @returns {Promise<Array>} Array of docs in the category
 */
async function getDocsInCategory(category: string): Promise<Page[]> {
  try {
    const categoryPath = path.join(docsDirectory, ...category.split("/"));

    // Check if category exists
    try {
      await fs.access(categoryPath);
    } catch {
      return [];
    }

    // Get all markdown files in category (non-recursive for direct children)
    const entries = await fs.readdir(categoryPath, { withFileTypes: true });
    const docs: Page[] = [];

    const candidates = entries.flatMap((entry) => {
      if (entry.name.endsWith(".md"))
        return [[...category.split("/"), entry.name.replace(".md", "")]];
      if (entry.isDirectory() && !entry.name.startsWith("_"))
        return [[...category.split("/"), entry.name, "index"]];
      return [];
    });
    const loaded = await Promise.all(candidates.map((candidate) => getDocByPath(candidate)));
    docs.push(...loaded.filter((doc): doc is Page => doc !== null));

    // Sort by order field
    return docs.sort((a, b) => a.order - b.order);
  } catch (error) {
    console.error(`Error getting docs in category ${category}:`, error);
    return [];
  }
}

/**
 * Get the navigation tree structure
 * @returns {Promise<{navigation: Array<any>, lastGenerated?: string | null}>} Navigation tree from docs-structure.json
 */
export async function getNavigationTree(): Promise<NavigationStructure> {
  try {
    const structurePath = path.join(process.cwd(), "public/docs-structure.json");

    try {
      const structureData = await fs.readFile(structurePath, "utf8");
      const structure: NavigationStructure = JSON.parse(structureData);
      return structure;
    } catch {
      // If structure file doesn't exist, return empty structure
      console.warn("docs-structure.json not found. Run generate:docs script.");
      return { navigation: [], lastGenerated: null };
    }
  } catch (error) {
    console.error("Error reading navigation tree:", error);
    return { navigation: [], lastGenerated: null };
  }
}

/**
 * Get all documentation pages (flattened)
 * @returns {Promise<Array>} All docs
 */
async function getAllDocs(): Promise<Page[]> {
  try {
    const files = await listMarkdownFiles(docsDirectory);
    const docs: Page[] = [];

    for (const file of files) {
      // Convert file path to doc path array
      const relativePath = file.relativePath.replace(".md", "");
      const pathArray = relativePath.split("/").filter(Boolean);

      const doc = await getDocByPath(pathArray);
      if (doc) {
        docs.push(doc);
      }
    }

    // Sort by category, then order
    return docs.sort((a, b) => {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.order - b.order;
    });
  } catch (error) {
    console.error("Error getting all docs:", error);
    return [];
  }
}

/**
 * Get previous and next docs based on navigation order
 * @param {string|Array<string>} currentPath - Current doc path
 * @returns {Promise<Object>} Object with prev and next docs
 */
export async function getAdjacentDocs(
  currentPath: string | string[],
): Promise<{ prev: Page | null; next: Page | null }> {
  try {
    const current = await getDocByPath(currentPath);
    if (!current) {
      return { prev: null, next: null };
    }

    // Get all docs in the same category
    const categoryDocs = await getDocsInCategory(current.category);

    // Find current doc index
    const currentIndex = categoryDocs.findIndex((doc) => doc.slug === current.slug);

    if (currentIndex === -1) {
      return { prev: null, next: null };
    }

    return {
      prev: currentIndex > 0 ? categoryDocs[currentIndex - 1] : null,
      next: currentIndex < categoryDocs.length - 1 ? categoryDocs[currentIndex + 1] : null,
    };
  } catch (error) {
    console.error("Error getting adjacent docs:", error);
    return { prev: null, next: null };
  }
}

/**
 * Get related docs based on tags and explicit related field
 * @param {Object} doc - Current doc object
 * @param {number} limit - Maximum number of related docs
 * @returns {Promise<Array>} Array of related docs
 */
export async function getRelatedDocs(doc: Page, limit = 5): Promise<RelatedPage[]> {
  try {
    // Get explicitly related docs from frontmatter
    const explicitRelated: RelatedPage[] = [];
    if (doc.related && doc.related.length > 0) {
      for (const relatedPath of doc.related) {
        const relatedDoc = await getDocByPath(relatedPath.split("/"));
        if (relatedDoc) {
          explicitRelated.push({ ...relatedDoc, relevance: 100 });
        }
      }
    }

    // Get all docs and score by tag similarity
    // The prebuild search index contains the metadata needed for related links.
    // Avoid opening and parsing every Markdown file for each article.
    let allDocs: RelatedSource[];
    try {
      const index: { docs: RelatedSource[] } = JSON.parse(
        await fs.readFile(path.join(process.cwd(), "public/search-index.json"), "utf8"),
      );
      allDocs = index.docs;
    } catch {
      allDocs = await getAllDocs();
    }
    const normalizedSlug = (value: string) => value.replace(/\/index$/, "");
    const scoredDocs: RelatedPage[] = [];

    for (const otherDoc of allDocs) {
      // User and developer pages do not suggest each other.
      if (isDevDoc(otherDoc.slug) !== isDevDoc(doc.slug)) continue;
      // Skip self and explicit related
      if (normalizedSlug(otherDoc.slug) === normalizedSlug(doc.slug)) continue;
      if (explicitRelated.some((d) => normalizedSlug(d.slug) === normalizedSlug(otherDoc.slug)))
        continue;

      // Calculate tag overlap
      const commonTags = doc.tags.filter((tag) => otherDoc.tags.includes(tag));
      const tagScore = commonTags.length * 10;

      // Boost docs in same category
      const categoryScore = otherDoc.category === doc.category ? 20 : 0;

      // Check if this doc links to the other
      const linkScore = doc.related?.includes(otherDoc.slug) ? 30 : 0;

      const totalScore = tagScore + categoryScore + linkScore;

      if (totalScore > 0) {
        scoredDocs.push({ ...otherDoc, relevance: totalScore });
      }
    }

    // Sort by relevance and combine with explicit related
    scoredDocs.sort((a, b) => b.relevance - a.relevance);
    const related = [...explicitRelated, ...scoredDocs].slice(0, limit);

    return related;
  } catch (error) {
    console.error("Error getting related docs:", error);
    return [];
  }
}

/**
 * Get doc slugs for static generation
 * @returns {Promise<Array>} Array of path arrays for Next.js generateStaticParams
 */
export async function getDocSlugs(): Promise<string[][]> {
  try {
    const files = await listMarkdownFiles(docsDirectory);

    return files.map((file) => {
      // Convert file path to slug array
      const relativePath = file.relativePath.replace(".md", "");
      const slug: string[] = relativePath.split("/").filter(Boolean);

      // Keep 'index' in the slug for Next.js static generation
      // The parsePath function in getDocByPath will handle it correctly
      return slug;
    });
  } catch (error) {
    console.error("Error getting doc slugs:", error);
    return [];
  }
}
