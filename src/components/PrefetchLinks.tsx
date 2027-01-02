"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function PrefetchLinks() {
  const router = useRouter();
  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
    const prefetch = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      const path = base && href.startsWith(base) ? href.slice(base.length) || "/" : href;
      router.prefetch(path);
    };
    document.addEventListener("pointerover", prefetch);
    document.addEventListener("focusin", prefetch);
    return () => {
      document.removeEventListener("pointerover", prefetch);
      document.removeEventListener("focusin", prefetch);
    };
  }, [router]);
  return null;
}
