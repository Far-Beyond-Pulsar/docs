/** Developer docs live under one top-level section; everything else is for users. */
export const DEV_SECTION = "engine-dev";

export function isDevDoc(slugOrPath: string): boolean {
  const slug = String(slugOrPath || "")
    .replace(/^\/+/, "")
    .replace(/^docs\//, "");
  return slug === DEV_SECTION || slug.startsWith(`${DEV_SECTION}/`);
}
