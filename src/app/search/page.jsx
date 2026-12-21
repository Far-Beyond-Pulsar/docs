"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { docRoute } from "@/utils/doc-routes";

const BASE = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";

function Results() {
  const params = useSearchParams();
  const query = (params.get("q") || "").trim();
  const [docs, setDocs] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${BASE}/search-index.json`)
      .then(async response => {
        if (!response.ok) throw new Error("Search index unavailable");
        const index = await response.json();
        if (active) setDocs(index.docs || []);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = query && docs ? docs.filter(doc =>
    terms.every(term => doc.searchText.includes(term))
  ).sort((a, b) =>
    Number(b.title.toLowerCase().includes(query.toLowerCase())) -
    Number(a.title.toLowerCase().includes(query.toLowerCase()))
  ) : [];

  return (
    <section className="docs-search-page">
      <Link href="/" className="text-accent text-sm">← Documentation</Link>
      <h1>Search documentation</h1>
      <form action={`${BASE}/search`} className="docs-search-form">
        <Search size={20} aria-hidden="true" />
        <input type="search" name="q" defaultValue={query} placeholder="Search the documentation" aria-label="Search documentation" required />
        <button type="submit">Search <ArrowRight size={16} /></button>
      </form>
      <p className="text-muted my-8" role="status">
        {failed ? "The search index could not load. Try refreshing." : !docs ? "Loading documentation…" : !query ? "Enter a search term." : `${results.length} results for “${query}”`}
      </p>
      {results.map(doc => (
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
  return <Suspense fallback={<p className="docs-search-page">Loading search…</p>}><Results /></Suspense>;
}
