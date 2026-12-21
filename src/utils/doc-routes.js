/** Convert generated documentation URLs to app-relative paths for next/link. */
export function docRoute(value) {
  if (!value) return "/";
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return value;
  const suffixStart = value.search(/[?#]/);
  const path = suffixStart < 0 ? value : value.slice(0, suffixStart);
  const suffix = suffixStart < 0 ? "" : value.slice(suffixStart);
  const route = path.replace(/^(?:\/?docs)(?=\/|$)/, "").replace(/\/index\/?$/, "");
  return "/" + route.replace(/^\/+/, "") + suffix;
}

/** For plain anchors, include the deployment base path exactly once. */
export function docHref(value) {
  const route = docRoute(value);
  if (!route.startsWith("/") || route.startsWith("//")) return route;
  return (process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "") + route;
}
