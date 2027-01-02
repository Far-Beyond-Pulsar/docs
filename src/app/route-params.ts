import { getDocSlugs } from "@/utils/docs";

export async function docStaticParams(dev: boolean) {
  const slugs = await getDocSlugs();
  const params = [];
  if (dev) params.push({ slug: [] });
  for (const slug of slugs) {
    if ((slug[0] === "engine-dev") !== dev) continue;
    const rest = dev ? slug.slice(1) : slug;
    if (dev && !rest.length) continue;
    params.push({ slug: rest });
    if (rest[rest.length - 1] === "index") {
      const categorySlug = rest.slice(0, -1);
      if (categorySlug.length > 0) params.push({ slug: categorySlug });
    }
  }
  if (!dev && process.env.NODE_ENV === "development") {
    params.push(...params.map(({ slug }) => ({ slug: ["docs", ...slug] })));
  }
  return params;
}
