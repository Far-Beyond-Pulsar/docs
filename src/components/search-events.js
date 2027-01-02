export const SEARCH_EVENT = "docs-search";

export function openSearch(query = "") {
  window.dispatchEvent(new CustomEvent(SEARCH_EVENT, { detail: query }));
}
