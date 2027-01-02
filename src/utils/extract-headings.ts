const SLUG_REPLACEMENTS: Record<string, string> = {
  "&": "and",
  "<": "less",
  ">": "greater",
  "%": "percent",
  $: "dollar",
  "|": "or",
};

export interface Heading {
  level: number;
  text: string;
  slug: string;
  position: number;
}

interface HeadingOptions {
  minLevel?: number;
  maxLevel?: number;
  includeH1?: boolean;
}

/**
 * Extracts headings from markdown content
 * @param content - Markdown content
 * @param options - Options for extraction
 * @returns Array of heading objects
 */
export function extractHeadings(content: string, options: HeadingOptions = {}): Heading[] {
  const {
    minLevel = 2, // H2 by default
    maxLevel = 4, // Up to H4 by default
    includeH1 = false, // Usually skip H1 as it's the page title
  } = options;

  const headings: Heading[] = [];

  // Regex to match markdown headings
  // Matches: ## Heading, ### Heading, etc.
  const headingRegex = /^(#{1,6})\s+(.+)$/gm;

  const usedSlugs = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = headingRegex.exec(content)) !== null) {
    const level = match[1].length;
    const text = match[2].trim();

    // Filter by level
    if (!includeH1 && level === 1) continue;
    if (level < minLevel || level > maxLevel) continue;

    // Remove markdown formatting from text
    const cleanText = text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // Remove links
      .replace(/`([^`]+)`/g, "$1") // Remove inline code
      .replace(/\*\*([^*]+)\*\*/g, "$1") // Remove bold
      .replace(/\*([^*]+)\*/g, "$1") // Remove italic
      .replace(/__([^_]+)__/g, "$1") // Remove bold (underscore)
      .replace(/_([^_]+)_/g, "$1") // Remove italic (underscore)
      .trim();

    // Generate slug from text
    const base = generateSlug(cleanText);
    let slug = base;
    let number = 2;
    while (usedSlugs.has(slug)) slug = `${base}-${number++}`;
    usedSlugs.add(slug);

    headings.push({
      level,
      text: cleanText,
      slug,
      position: match.index,
    });
  }

  return headings;
}

/**
 * Generate slug from heading text
 * @param text - Heading text
 * @returns URL-safe slug
 */
export function generateSlug(text: string): string {
  return text
    .normalize()
    .replace(/[&<>%$|]/g, (char) => SLUG_REPLACEMENTS[char])
    .replace(/-/g, " ")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
}
