import { getDocByPath, getAdjacentDocs, getRelatedDocs } from "@/utils/docs";
import { extractHeadings } from "@/utils/extract-headings";
import Markdown from "@/components/Markdown";
import { formatDate } from "@/utils/date-formatter";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";

export default async function DocPage({ slug }: { slug: string[] }) {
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
      <div className="doc-page">
        <article className="doc-content">
          <header className="mb-8">
            <h1 className="text-4xl font-semibold mb-4">{doc.title}</h1>

            {doc.description && (
              <p className="text-xl text-muted-foreground mb-4">{doc.description}</p>
            )}

            <div className="flex items-center gap-4 text-sm text-muted-foreground border-b border-border pb-4">
              <span>Updated {formatDate(doc.lastUpdated)}</span>
              <span>•</span>
              <span>{doc.readingTime} min read</span>
              {doc.tags && doc.tags.length > 0 && (
                <>
                  <span>•</span>
                  <div className="flex gap-2">
                    {doc.tags.slice(0, 3).map((tag: string) => (
                      <span key={tag} className="px-2 py-1 bg-card rounded text-xs">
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
              className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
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
            <div className="mt-12 pt-8 border-t border-border">
              <h2 className="text-2xl font-semibold mb-4">Related Documentation</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {related.map((relatedDoc: any) => (
                  <Link
                    key={relatedDoc.slug}
                    href={docRoute(relatedDoc.slug)}
                    className="block p-4 border border-border rounded-lg hover:border-primary transition-colors"
                  >
                    <h3 className="font-semibold mb-2">{relatedDoc.title}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {relatedDoc.description}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <nav className="mt-12 pt-8 border-t border-border flex justify-between">
            {prev ? (
              <Link
                href={docRoute(prev.slug)}
                className="flex items-center gap-2 text-primary hover:underline"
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
                  <div className="text-sm text-muted-foreground">Previous</div>
                  <div className="font-semibold">{prev.title}</div>
                </div>
              </Link>
            ) : (
              <div />
            )}

            {next && (
              <Link
                href={docRoute(next.slug)}
                className="flex items-center gap-2 text-primary hover:underline text-right"
              >
                <div>
                  <div className="text-sm text-muted-foreground">Next</div>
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

        <div id="toc-data" data-headings={JSON.stringify(headings)} className="hidden" />
      </div>
    );
  } catch (error) {
    console.error("Error rendering doc page:", error);
    return (
      <div className="max-w-4xl mx-auto text-center py-12">
        <h1 className="text-3xl font-semibold text-destructive mb-4">
          Error Loading Documentation
        </h1>
        <p className="mb-6">Sorry, we couldn't load this page. Please try again later.</p>
        <Link
          href="/"
          className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/80"
        >
          Return to Docs Home
        </Link>
      </div>
    );
  }
}
