/** Convert generated documentation URLs to app-relative paths for next/link. */
export function docRoute(value?: string): string {
  if (!value) return "/";
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return value;
  const suffixStart = value.search(/[?#]/);
  const path = suffixStart < 0 ? value : value.slice(0, suffixStart);
  const suffix = suffixStart < 0 ? "" : value.slice(suffixStart);
  const route = path.replace(/^(?:\/?docs)(?=\/|$)/, "").replace(/\/index\/?$/, "");
  return "/" + route.replace(/^\/+/, "") + suffix;
}
