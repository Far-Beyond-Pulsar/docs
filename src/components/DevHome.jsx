"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import DocsSearchForm from "@/components/DocsSearchForm";
import StartCard from "@/components/StartCard";
import { DevModeSwitch, useDevMode } from "@/components/DevMode";
import VersionMenu from "@/components/VersionMenu";
import { docRoute } from "@/utils/doc-routes";
import { DEV_SECTION } from "@/utils/audience";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";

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
    pages.unshift({
      title: node.indexPage.title,
      path: node.indexPage.path,
      description: node.description,
    });
  }
  return pages;
}

export default function DevHome() {
  const { dev } = useDevMode();
  const [pages, setPages] = useState([]);

  useEffect(() => {
    if (!dev) return;
    let active = true;
    fetch(`${BASE}/docs-structure.json`)
      .then((response) => (response.ok ? response.json() : { navigation: [] }))
      .then((structure) => {
        if (!active) return;
        const engineDev = (structure.navigation || []).find((c) => c.slug === DEV_SECTION);
        setPages(
          engineDev
            ? collectPages(engineDev).filter((p) => p.path !== engineDev.indexPage?.path)
            : [],
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [dev]);

  if (!dev) return null;

  return (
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
            {pages.map((p) => (
              <StartCard key={p.path} title={p.title} desc={p.description} href={p.path} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
