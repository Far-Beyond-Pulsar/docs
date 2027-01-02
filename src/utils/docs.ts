import fs from "fs/promises";
import { isDevDoc } from "./audience";
import path from "path";
import { listMarkdownFiles, parseFrontmatter } from "./markdown";
import type { NavItem, Page, PageLink } from "@/types/docs";

const docsDirectory = path.join(process.cwd(), "public/docs");

/**
 * Parse doc path from array to string parts
 */
function parsePath(pathInput: string | string[]) {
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

    // Generate excerpt if not explicitly provided
    let docExcerpt = data.excerpt || data.description;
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
      slug,
      path: pathArray,
      sourceFile: path.relative(process.cwd(), filePath),
      category,
      content,
      title: data.title || "Untitled",
      description: data.description || docExcerpt,
      date: data.date || stats.birthtime.toISOString(),
      lastUpdated: data.lastUpdated || stats.mtime.toISOString(),
      tags: data.tags || [],
      excerpt: docExcerpt,
      readingTime,
      order: data.order || 999,
      related: data.related || [],
      ...data, // Include all frontmatter data
    };
  } catch (error) {
    console.error(`Error getting doc for path ${pathInput}:`, error);
    return null;
  }
}

/**
 * Get all docs in a specific category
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
 */
export async function getNavigationTree(): Promise<{ navigation: NavItem[] }> {
  try {
    const structurePath = path.join(process.cwd(), "public/docs-structure.json");

    try {
      const structureData = await fs.readFile(structurePath, "utf8");
      return JSON.parse(structureData);
    } catch {
      // If structure file doesn't exist, return empty structure
      console.warn("docs-structure.json not found. Run generate:docs script.");
      return { navigation: [] };
    }
  } catch (error) {
    console.error("Error reading navigation tree:", error);
    return { navigation: [] };
  }
}

/**
 * Get all documentation pages (flattened)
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
 */
export async function getRelatedDocs(doc: Page, limit = 5): Promise<PageLink[]> {
  try {
    // Get explicitly related docs from frontmatter
    const explicitRelated: PageLink[] = [];
    if (doc.related && doc.related.length > 0) {
      for (const relatedPath of doc.related) {
        const relatedDoc = await getDocByPath(relatedPath.split("/"));
        if (relatedDoc) {
          explicitRelated.push(relatedDoc);
        }
      }
    }

    // Get all docs and score by tag similarity
    // The prebuild search index contains the metadata needed for related links.
    // Avoid opening and parsing every Markdown file for each article.
    let allDocs: Pick<Page, "slug" | "title" | "description" | "category" | "tags">[];
    try {
      const index = JSON.parse(
        await fs.readFile(path.join(process.cwd(), "public/search-index.json"), "utf8"),
      );
      allDocs = index.docs;
    } catch {
      allDocs = await getAllDocs();
    }
    const normalizedSlug = (value: string) => value.replace(/\/index$/, "");
    const scoredDocs: (PageLink & { relevance: number })[] = [];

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
