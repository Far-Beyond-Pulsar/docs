"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import DocsSearchForm from "@/components/DocsSearchForm";
import { docRoute } from "@/utils/doc-routes";
import { DevModeSwitch, useDevMode } from "@/components/DevMode";
import { isDevDoc } from "@/utils/audience";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";

function Results() {
  const params = useSearchParams();
  const { dev } = useDevMode();
  const query = (params.get("q") || "").trim();
  const [docs, setDocs] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${BASE}/search-index.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Search index unavailable");
        const index = await response.json();
        if (active) setDocs(index.docs || []);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results =
    query && docs
      ? docs
          .filter(
            (doc) =>
              isDevDoc(doc.slug) === dev && terms.every((term) => doc.searchText.includes(term)),
          )
          .sort(
            (a, b) =>
              Number(b.title.toLowerCase().includes(query.toLowerCase())) -
              Number(a.title.toLowerCase().includes(query.toLowerCase())),
          )
      : [];

  return (
    <section className="docs-search-page">
      <Link href="/" className="text-sm text-primary">
        ← Documentation
      </Link>
      <h1>{dev ? "Search developer docs" : "Search documentation"}</h1>
      <DevModeSwitch className="dev-switch-inline" />
      <DocsSearchForm query={query} />
      <p className="my-8 text-muted-foreground" role="status">
        {failed
          ? "The search index could not load. Try refreshing."
          : !docs
            ? "Loading documentation…"
            : !query
              ? "Enter a search term."
              : `${results.length} results for “${query}”`}
      </p>
      {results.map((doc) => (
        <Link key={doc.id} href={docRoute(doc.url || doc.slug)} className="docs-search-result">
          <div>
            <h2>{doc.title}</h2>
            <p>{doc.description || doc.excerpt}</p>
          </div>
          <ArrowRight size={18} />
        </Link>
      ))}
    </section>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<p className="docs-search-page">Loading search…</p>}>
      <Results />
    </Suspense>
  );
}
