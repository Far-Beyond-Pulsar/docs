import {
  getDocByPath,
  getDocSlugs,
  getAdjacentDocs,
  getRelatedDocs,
  getNavigationTree,
} from "@/utils/docs";
import { extractHeadings } from "@/utils/extract-headings";
import Markdown from "@/components/Markdown";
import { formatDate } from "@/utils/date-formatter";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";
import DocsReadingLayout from "@/components/DocsReadingLayout";
import { drawIcons } from "@/utils/nav-icons";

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

export default async function DocPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const structure = await getNavigationTree();
  const navigation = drawIcons(structure.navigation || [], "FileText");
  const pathname = `/docs/${slug.join("/")}`;
  if (slug[0] === "docs") {
    redirect(docRoute(slug.slice(1).join("/")));
  }

  try {
    const doc = (await getDocByPath(slug)) as any;

    if (!doc) notFound();

    const headings = extractHeadings(doc.content);
    const [adjacent, related] = (await Promise.all([
      getAdjacentDocs(slug),
      getRelatedDocs(doc, 3),
    ])) as any;
    const { prev, next } = adjacent;

    return (
      <DocsReadingLayout navigation={navigation} pathname={pathname} headings={headings}>
        <div className="doc-page">
          <article className="doc-content">
            <header className="mb-8">
              <h1 className="text-4xl font-semibold mb-4">{doc.title}</h1>

              {doc.description && <p className="text-xl text-muted mb-4">{doc.description}</p>}

              <div className="flex items-center gap-4 text-sm text-muted border-b border-divider pb-4">
                <span>Updated {formatDate(doc.lastUpdated)}</span>
                <span>•</span>
                <span>{doc.readingTime} min read</span>
                {doc.tags && doc.tags.length > 0 && (
                  <>
                    <span>•</span>
                    <div className="flex gap-2">
                      {doc.tags.slice(0, 3).map((tag: string) => (
                        <span key={tag} className="px-2 py-1 bg-panel rounded text-xs">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </header>

            <div className="mb-6">
              <Link
                href={`https://github.com/Far-Beyond-Pulsar/docs/edit/main/public/docs/${slug.join("/")}.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-accent hover:underline"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
                </svg>
                Edit this page on GitHub
              </Link>
            </div>

            <div className="prose prose-lg max-w-none">
              <Markdown
                content={doc.content}
                pathname={`/${doc.path.join("/")}`}
                sourceFile={doc.sourceFile}
                headings={headings}
              />
            </div>

            {related.length > 0 && (
              <div className="mt-12 pt-8 border-t border-divider">
                <h2 className="text-2xl font-semibold mb-4">Related Documentation</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {related.map((relatedDoc: any) => (
                    <Link
                      key={relatedDoc.slug}
                      href={docRoute(relatedDoc.slug)}
                      className="block p-4 border border-divider rounded-lg hover:border-blue-500 transition-colors"
                    >
                      <h3 className="font-semibold mb-2">{relatedDoc.title}</h3>
                      <p className="text-sm text-muted line-clamp-2">{relatedDoc.description}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <nav className="mt-12 pt-8 border-t border-divider flex justify-between">
              {prev ? (
                <Link
                  href={docRoute(prev.slug)}
                  className="flex items-center gap-2 text-accent hover:underline"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 19l-7-7 7-7"
                    />
                  </svg>
                  <div>
                    <div className="text-sm text-muted">Previous</div>
                    <div className="font-semibold">{prev.title}</div>
                  </div>
                </Link>
              ) : (
                <div />
              )}

              {next && (
                <Link
                  href={docRoute(next.slug)}
                  className="flex items-center gap-2 text-accent hover:underline text-right"
                >
                  <div>
                    <div className="text-sm text-muted">Next</div>
                    <div className="font-semibold">{next.title}</div>
                  </div>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </Link>
              )}
            </nav>
          </article>
        </div>
      </DocsReadingLayout>
    );
  } catch (error) {
    console.error("Error rendering doc page:", error);
    return (
      <DocsReadingLayout navigation={navigation} pathname={pathname} headings={[]}>
        <div className="max-w-4xl mx-auto text-center py-12">
          <h1 className="text-3xl font-semibold text-red-600 mb-4">Error Loading Documentation</h1>
          <p className="mb-6">Sorry, we couldn't load this page. Please try again later.</p>
          <Link href="/" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">
            Return to Docs Home
          </Link>
        </div>
      </DocsReadingLayout>
    );
  }
}
