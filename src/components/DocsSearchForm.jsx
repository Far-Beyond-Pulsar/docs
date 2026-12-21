"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";

export default function DocsSearchForm({ query = "" }) {
  const router = useRouter();
  return (
    <form
      action={`${process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || ""}/search`}
      className="docs-search-form"
      onSubmit={event => {
        event.preventDefault();
        const value = String(new FormData(event.currentTarget).get("q") || "").trim();
        if (value) router.push("/search?q=" + encodeURIComponent(value));
      }}
    >
      <Search size={20} aria-hidden="true" />
      <input key={query} type="search" name="q" defaultValue={query} placeholder="Search the documentation" aria-label="Search documentation" required />
      <button type="submit">Search <ArrowRight size={16} /></button>
    </form>
  );
}
