import { Search, ArrowRight, Github, MessageSquare, ChevronRight } from "lucide-react";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
import Link from "next/link";
import DocsSearchForm from "@/components/DocsSearchForm";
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

const accentFor = () => "var(--accent-light)";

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

/** Return top-level display sections from a category's children */
function buildSections(category) {
  // Each direct child that is a sub-category becomes its own section
  // Direct page children are grouped into an "Other" bucket
  const sections = [];
  const loosePages = [];

  for (const child of category.children ?? []) {
    if (child.type === "page") {
      loosePages.push({ title: child.title, path: child.path, description: child.description });
    } else if (child.children?.length || child.indexPage) {
      // Sub-category: use its own children + index as pages
      const pages = [];
      if (child.indexPage?.path) {
        pages.push({
          title: child.title,
          path: child.indexPage.path,
          description: child.description,
        });
      }
      for (const grandchild of child.children ?? []) {
        if (grandchild.type === "page" && grandchild.path) {
          pages.push({ title: grandchild.title, path: grandchild.path });
        } else if (grandchild.children?.length || grandchild.indexPage) {
          // Nested sub-category — add its index
          if (grandchild.indexPage?.path) {
            pages.push({
              title: grandchild.title,
              path: grandchild.indexPage.path,
              description: grandchild.description,
            });
          }
        }
      }
      sections.push({ title: child.title, slug: child.slug ?? "", pages });
    }
  }

  if (loosePages.length) {
    sections.push({
      title: category.title,
      slug: category.slug ?? "",
      pages: loosePages,
      isLoose: true,
    });
  }

  return sections;
}

// ─── Components ───────────────────────────────────────────────────────────────

function StartCard({ title, desc, href, badge }) {
  return (
    <Link
      href={docRoute(href)}
      className="group flex flex-col gap-2 bg-background border border-white/[0.07] rounded-lg p-5 hover:border-white/[0.16] hover:bg-background transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-white/85 group-hover:text-white transition-colors leading-snug">
          {title}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {badge && (
            <span className="px-2 py-0.5 bg-[#0ea5e9]/15 border border-[#0ea5e9]/25 rounded text-[10px] text-[#0ea5e9] font-semibold tracking-wide">
              {badge}
            </span>
          )}
          <ArrowRight className="w-3.5 h-3.5 text-muted group-hover:text-muted transition-colors shrink-0" />
        </div>
      </div>
      {desc && <p className="text-xs text-muted leading-relaxed line-clamp-2">{desc}</p>}
    </Link>
  );
}

function PageRow({ title, path, description }) {
  return (
    <Link
      href={docRoute(path)}
      className="group flex items-start justify-between gap-4 py-3 border-b border-white/[0.05] last:border-0 -mx-4 px-4 hover:bg-white/[0.025] rounded transition-colors"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white/75 group-hover:text-white transition-colors mb-0.5 truncate">
          {title}
        </p>
        {description && (
          <p className="text-xs text-muted leading-relaxed line-clamp-1">{description}</p>
        )}
      </div>
      <ArrowRight className="w-3.5 h-3.5 text-muted group-hover:text-muted transition-colors mt-0.5 shrink-0" />
    </Link>
  );
}

function SectionBlock({ section, color }) {
  if (!section.pages?.length) return null;
  return (
    <div>
      {!section.isLoose && (
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-xs font-semibold tracking-[0.18em] uppercase" style={{ color }}>
            {section.title}
          </h3>
        </div>
      )}
      <div className="border-t border-white/15 px-4 divide-y divide-white/[0.04]">
        {section.pages.map((p) => (
          <PageRow key={p.path} {...p} />
        ))}
      </div>
    </div>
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
      const sections = buildSections(child);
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

  const totalPages = structure.totalPages ?? nav.reduce((s, c) => s + (c.children?.length ?? 0), 0);

  return (
    <div className="docs-home">
      <div className="dev-only">
        <div className="docs-home-hero">
          <div>
            <p className="docs-kicker">Engine development</p>
            <h1>Build Pulsar itself.</h1>
            <p>Source builds, engine internals and contributing, for people changing the engine.</p>
            <DocsSearchForm />
            <div className="hero-controls">
              <DevModeSwitch className="dev-switch-inline" />
              <VersionMenu />
            </div>
          </div>
          <nav className="docs-home-nav" aria-label="Developer resources">
            <Link href={docRoute(`/${DEV_SECTION}`)}>
              Start here <ArrowRight size={18} />
            </Link>
            <a href="https://dev.pulsarnative.com">
              Contributor guide <ArrowRight size={18} />
            </a>
            <a href="https://github.com/Far-Beyond-Pulsar/Pulsar-Native">
              Source code <ArrowRight size={18} />
            </a>
          </nav>
        </div>
        <div className="docs-home-index">
          <section>
            <h2 className="docs-section-title mb-6">Developer pages</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {devPages.map((p) => (
                <StartCard key={p.path} title={p.title} desc={p.description} href={p.path} />
              ))}
            </div>
          </section>
        </div>
      </div>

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
              <div className="flex items-center gap-3 mb-6">
                <h2 className="docs-section-title">Getting Started</h2>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
              <div className="flex items-center gap-3 mb-8">
                <h2 className="docs-section-title">Reference</h2>
                <span className="text-xs text-muted ml-1">{coreSections.length} sections</span>
              </div>

              <div className="grid md:grid-cols-2 gap-x-12 gap-y-10">
                {coreSections
                  .filter((section) => !section.single)
                  .map((section) => {
                    const color = accentFor(section.slug);
                    return (
                      <div key={section.slug}>
                        <div className="flex items-center gap-2 mb-3">
                          <h3 className="text-xl font-semibold" style={{ color }}>
                            {section.title}
                          </h3>
                        </div>
                        <div className="border-t border-white/15 px-4 divide-y divide-white/[0.04]">
                          {section.pages.map((p) => (
                            <PageRow key={p.path} {...p} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          )}

          {coreSections.some((section) => section.single) && (
            <section aria-label="Engine systems">
              <h2 className="docs-section-title mb-6">Engine systems</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-10">
                {coreSections
                  .filter((section) => section.single)
                  .map((section) => (
                    <div key={section.slug} className="border-t border-divider px-4">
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
                <div className="flex items-center gap-3 mb-6">
                  <h2 className="docs-section-title">Guides</h2>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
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
            <div className="grid sm:grid-cols-2 gap-4">
              <a
                href="https://github.com/Far-Beyond-Pulsar/Pulsar-Native"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-4 bg-background border border-white/[0.07] rounded-lg p-5 hover:border-white/[0.16] transition-all"
              >
                <Github className="w-5 h-5 text-muted group-hover:text-muted mt-0.5 shrink-0 transition-colors" />
                <div>
                  <p className="text-sm font-semibold text-white/80 group-hover:text-white mb-1 transition-colors">
                    GitHub — Pulsar-Native
                  </p>
                  <p className="text-xs text-muted leading-relaxed">
                    Source code, open issues, pull requests, and release history.
                  </p>
                </div>
              </a>
              <a
                href="https://github.com/orgs/Far-Beyond-Pulsar/discussions"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-4 bg-background border border-white/[0.07] rounded-lg p-5 hover:border-white/[0.16] transition-all"
              >
                <MessageSquare className="w-5 h-5 text-muted group-hover:text-muted mt-0.5 shrink-0 transition-colors" />
                <div>
                  <p className="text-sm font-semibold text-white/80 group-hover:text-white mb-1 transition-colors">
                    GitHub Discussions
                  </p>
                  <p className="text-xs text-muted leading-relaxed">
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
