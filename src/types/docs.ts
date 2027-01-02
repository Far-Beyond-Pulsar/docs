import type { ReactNode } from "react";

/** What a link to a page shows. */
export interface PageLink {
  slug: string;
  title: string;
  description: string;
}

export interface Page extends PageLink {
  path: string[];
  sourceFile: string;
  content: string;
  category: string;
  order: number;
  tags: string[];
  related: string[];
  excerpt: string;
  date: string;
  lastUpdated: string;
  readingTime: number;
}

/** An entry of the sidebar: a page, or a folder with `children`. */
export interface NavItem {
  slug: string;
  title: string;
  description?: string;
  type?: "page" | "category";
  path?: string;
  indexPage?: { title: string; path: string };
  /** The name of a Lucide icon, or the drawn icon. */
  icon?: ReactNode;
  order?: number;
  children?: NavItem[];
}
