import { ArrowRight, MessageSquare } from "lucide-react";
import GithubIcon from "@/components/GithubIcon";
import Link from "next/link";
import DevHome from "@/views/home/components/dev-home";
import DocsSearchForm from "@/components/DocsSearchForm";
import StartCard from "@/views/home/components/start-card";
import { docRoute } from "@/utils/doc-routes";
import { getNavigationTree } from "@/utils/docs";
import { DevModeSwitch } from "@/components/DevMode";
import VersionMenu from "@/components/VersionMenu";
import { DEV_SECTION } from "@/utils/audience";

export const metadata = {
  title: "Pulsar Documentation",
  description:
    "Official documentation for the Pulsar game engine — architecture, renderer, editor, scripting, and more.",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Recursively collect all leaf pages from a nav node */
function collectPages(node) {
  const pages = [];
  if (node.type === "page" && node.path) {
    pages.push({ title: node.title, path: node.path, description: node.description });
  }
  if (node.children?.length) {
    for (const child of node.children) pages.push(...collectPages(child));
  }
  if (node.indexPage?.path && node.type !== "page") {
    // Put the index page first
    pages.unshift({
      title: node.indexPage.title,
      path: node.indexPage.path,
      description: node.description,
    });
  }
  return pages;
}

// ─── Components ───────────────────────────────────────────────────────────────

function PageRow({ title, path, description }) {
  return (
    <Link
      href={docRoute(path)}
      className="group -mx-4 flex items-start justify-between gap-4 rounded border-b border-border px-4 py-3 transition-colors last:border-0 hover:bg-card"
    >
      <div className="min-w-0">
        <p className="mb-0.5 truncate text-sm font-semibold text-foreground transition-colors">
          {title}
        </p>
        {description && (
          <p className="line-clamp-1 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors" />
    </Link>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function DocsHome() {
  const structure = await getNavigationTree();
  const nav = structure.navigation ?? [];

  const gettingStarted = nav.find((c) => c.slug === "getting-started");
  const coreConcepts = nav.find((c) => c.slug === "core-concepts");
  const guides = nav.find((c) => c.slug === "guides");

  // Getting started: installation children + top-level pages
  const startPages = [];
  for (const child of gettingStarted?.children ?? []) {
    if (child.type === "page" && child.path) {
      startPages.push({ title: child.title, href: child.path, desc: child.description });
    } else if (child.children?.length) {
      // Installation sub-category — add its children first
      for (const gc of child.children) {
        if (gc.type === "page" && gc.path) {
          startPages.push({ title: gc.title, href: gc.path, desc: gc.description });
        }
      }
    }
  }

  // Mark first page as "Start here"
  if (startPages.length) startPages[0].badge = "Start here";

  // Core concepts: build display sections from top-level children
  const coreSections = [];
  for (const child of coreConcepts?.children ?? []) {
    if (child.type === "page" && child.path) {
      // Loose page — add to a misc bucket at the end
      coreSections.push({
        title: child.title,
        slug: child.slug ?? child.path,
        pages: [{ title: child.title, path: child.path, description: child.description }],
        isLoose: true,
        single: true,
      });
    } else {
      // Treat the sub-category itself as one section
      const pages = [];
      if (child.indexPage?.path) {
        pages.push({
          title: child.title,
          path: child.indexPage.path,
          description: child.description,
        });
      }
      for (const gc of child.children ?? []) {
        if (gc.type === "page" && gc.path) {
          pages.push({ title: gc.title, path: gc.path, description: gc.description });
        } else if (gc.indexPage?.path) {
          pages.push({ title: gc.title, path: gc.indexPage.path, description: gc.description });
        }
      }
      if (pages.length) {
        coreSections.push({ title: child.title, slug: child.slug ?? "", pages });
      }
    }
  }

  // Guides pages
  const guidePages = [];
  for (const child of guides?.children ?? []) {
    if (child.type === "page" && child.path) {
      guidePages.push({ title: child.title, path: child.path, description: child.description });
    } else if (child.indexPage?.path) {
      guidePages.push({
        title: child.title,
        path: child.indexPage.path,
        description: child.description,
      });
    }
  }

  const engineDev = nav.find((c) => c.slug === DEV_SECTION);
  const devPages = engineDev
    ? collectPages(engineDev).filter((p) => p.path !== engineDev.indexPage?.path)
    : [];

  return (
    <div className="docs-home">
      <DevHome pages={devPages} />

      <div className="user-only">
        <div className="docs-home-hero">
          <div>
            <p className="docs-kicker">Pulsar documentation</p>
            <h1>Build with Pulsar.</h1>
            <p>
              Explore the engine, learn its systems and find the reference you need while building
              your game.
            </p>
            <DocsSearchForm />
            <div className="hero-controls">
              <DevModeSwitch className="dev-switch-inline" />
              <VersionMenu />
            </div>
          </div>
          <nav className="docs-home-nav" aria-label="Documentation sections">
            <Link href={docRoute(startPages[0]?.href ?? "/getting-started")}>
              Quick start <ArrowRight size={18} />
            </Link>
            {startPages.length > 0 && (
              <a href="#getting-started">
                Installation &amp; setup <ArrowRight size={18} />
              </a>
            )}
            {coreSections.length > 0 ? (
              <a href="#reference">
                Engine reference <ArrowRight size={18} />
              </a>
            ) : (
              coreConcepts?.indexPage?.path && (
                <Link href={docRoute(coreConcepts.indexPage.path)}>
                  Engine reference <ArrowRight size={18} />
                </Link>
              )
            )}
            {guidePages.length > 0 && (
              <a href="#guides">
                Guides <ArrowRight size={18} />
              </a>
            )}
          </nav>
        </div>
        <div className="docs-home-index">
          {/* ── Getting Started ── */}
          {startPages.length > 0 && (
            <section id="getting-started">
              <div className="mb-6 flex items-center gap-3">
                <h2 className="docs-section-title">Getting Started</h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {startPages.map((p) => (
                  <StartCard
                    key={p.href}
                    title={p.title}
                    desc={p.desc}
                    href={p.href}
                    badge={p.badge}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Divider */}

          {/* ── Core Concepts ── */}
          {coreSections.length > 0 && (
            <section id="reference">
              <div className="mb-8 flex items-center gap-3">
                <h2 className="docs-section-title">Reference</h2>
                <span className="ml-1 text-xs text-muted-foreground">
                  {coreSections.length} sections
                </span>
              </div>

              <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
                {coreSections
                  .filter((section) => !section.single)
                  .map((section) => (
                    <div key={section.slug}>
                      <div className="mb-3 flex items-center gap-2">
                        <h3 className="text-xl font-semibold text-primary">{section.title}</h3>
                      </div>
                      <div className="border-t border-border px-4">
                        {section.pages.map((p) => (
                          <PageRow key={p.path} {...p} />
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {coreSections.some((section) => section.single) && (
            <section aria-label="Engine systems">
              <h2 className="docs-section-title mb-6">Engine systems</h2>
              <div className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
                {coreSections
                  .filter((section) => section.single)
                  .map((section) => (
                    <div key={section.slug} className="border-t border-border px-4">
                      <PageRow {...section.pages[0]} />
                    </div>
                  ))}
              </div>
            </section>
          )}
          {/* ── Guides ── */}
          {guidePages.length > 0 && (
            <>
              <section id="guides">
                <div className="mb-6 flex items-center gap-3">
                  <h2 className="docs-section-title">Guides</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {guidePages.map((p) => (
                    <StartCard key={p.path} title={p.title} desc={p.description} href={p.path} />
                  ))}
                </div>
              </section>
            </>
          )}

          {/* Divider */}

          {/* ── External ── */}
          <section>
            <h2 className="docs-section-title mb-5">Community &amp; Source</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <a
                href="https://github.com/Far-Beyond-Pulsar/Pulsar-Native"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-4 rounded-lg border border-border bg-background p-5 transition-all hover:border-border-strong"
              >
                <GithubIcon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground transition-colors" />
                <div>
                  <p className="mb-1 text-sm font-semibold text-foreground transition-colors">
                    GitHub — Pulsar-Native
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Source code, open issues, pull requests, and release history.
                  </p>
                </div>
              </a>
              <a
                href="https://github.com/orgs/Far-Beyond-Pulsar/discussions"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-4 rounded-lg border border-border bg-background p-5 transition-all hover:border-border-strong"
              >
                <MessageSquare className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground transition-colors" />
                <div>
                  <p className="mb-1 text-sm font-semibold text-foreground transition-colors">
                    GitHub Discussions
                  </p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Ask questions, share ideas, and connect with contributors.
                  </p>
                </div>
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
