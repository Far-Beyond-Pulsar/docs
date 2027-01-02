import DocPage from "@/views/doc/doc.view";
import { getDocByPath, getDocSlugs } from "@/utils/docs";

export async function generateStaticParams() {
  try {
    const slugs = await getDocSlugs();
    const params = [];

    for (const slug of slugs) {
      params.push({ slug });

      if (slug[slug.length - 1] === "index") {
        const categorySlug = slug.slice(0, -1);
        if (categorySlug.length > 0) {
          params.push({ slug: categorySlug });
        }
      }
    }

    if (process.env.NODE_ENV === "development") {
      params.push(...params.map(({ slug }) => ({ slug: ["docs", ...slug] })));
    }
    return params;
  } catch (error) {
    console.error("Error generating static params:", error);
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }) {
  try {
    const { slug } = await params;
    const doc = (await getDocByPath(slug)) as any;

    if (!doc) {
      return {
        title: "Page Not Found",
        description: "The requested documentation page could not be found.",
      };
    }

    return {
      title: `${doc.title} | Pulsar Docs`,
      description: doc.description,
      // Search engines list only the newest released version.
      ...(process.env.DOCS_NOINDEX ? { robots: { index: false } } : {}),
      openGraph: {
        title: doc.title,
        description: doc.description,
        type: "article",
        modifiedTime: doc.lastUpdated,
        tags: doc.tags,
      },
    };
  } catch {
    return { title: "Error", description: "There was an error loading this page" };
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <DocPage slug={slug} />;
}
