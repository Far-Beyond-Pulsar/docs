import DocPage, { docMetadata } from "@/components/DocPage";
import { getDocSlugs } from "@/utils/docs";

export async function generateStaticParams() {
  const slugs = await getDocSlugs();
  const params = [];
  for (const slug of slugs) {
    if (slug[0] === "engine-dev") continue;
    params.push({ slug });
    if (slug[slug.length - 1] === "index") {
      const categorySlug = slug.slice(0, -1);
      if (categorySlug.length > 0) params.push({ slug: categorySlug });
    }
  }
  if (process.env.NODE_ENV === "development") {
    params.push(...params.map(({ slug }) => ({ slug: ["docs", ...slug] })));
  }
  return params;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return docMetadata(slug);
}

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} />;
}
