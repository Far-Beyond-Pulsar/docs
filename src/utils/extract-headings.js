// src/utils/extract-headings.js

const SLUG_REPLACEMENTS = {
  "&": "and",
  "<": "less",
  ">": "greater",
  "%": "percent",
  $: "dollar",
  "|": "or",
};

/**
 * Extracts headings from markdown content
 * @param {string} content - Markdown content
 * @param {Object} options - Options for extraction
 * @returns {Array} Array of heading objects
 */
export function extractHeadings(content, options = {}) {
  const {
    minLevel = 2, // H2 by default
    maxLevel = 4, // Up to H4 by default
    includeH1 = false, // Usually skip H1 as it's the page title
  } = options;

  const headings = [];

  // Regex to match markdown headings
  // Matches: ## Heading, ### Heading, etc.
  const headingRegex = /^(#{1,6})\s+(.+)$/gm;

  // Store heading positions for later content extraction
  const headingPositions = [];
  const usedSlugs = new Set();
  let match;

  // First pass: collect all headings with their positions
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

    headingPositions.push({
      level,
      text: cleanText,
      slug,
      position: match.index,
      children: [],
    });
  }

  // Second pass: extract callouts for each heading section
  // Match callouts in blockquotes: > [!NOTE], > [!TIP], etc.
  const calloutRegex = /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/im;

  for (let i = 0; i < headingPositions.length; i++) {
    const heading = headingPositions[i];
    const nextHeading = headingPositions[i + 1];

    // Extract content between this heading and the next
    const startPos = heading.position;
    const endPos = nextHeading ? nextHeading.position : content.length;
    const sectionContent = content.substring(startPos, endPos);

    // Find all callouts in this section
    const callouts = new Set();
    const lines = sectionContent.split("\n");

    for (const line of lines) {
      const calloutMatch = line.match(calloutRegex);
      if (calloutMatch) {
        callouts.add(calloutMatch[1].toLowerCase());
      }
    }

    heading.callouts = Array.from(callouts);
    headings.push(heading);
  }

  return headings;
}

/**
 * Generate slug from heading text
 * @param {string} text - Heading text
 * @returns {string} URL-safe slug
 */
export function generateSlug(text) {
  return text
    .normalize()
    .replace(/[&<>%$|]/g, (char) => SLUG_REPLACEMENTS[char])
    .replace(/-/g, " ")
    .replace(/[^A-Za-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
}
