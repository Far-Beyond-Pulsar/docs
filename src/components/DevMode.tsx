"use client";

import { createContext, useContext, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Cog, Wrench, X } from "lucide-react";
import { DEV_SECTION, isDevDoc } from "@/utils/audience";

const DevGears = dynamic(() => import("@/components/DevGears"), { ssr: false });
const SearchLauncher = dynamic(() => import("@/components/SearchLauncher"), { ssr: false });

const STORAGE_KEY = "pulsar-docs-dev-mode";

const DevModeContext = createContext({ dev: false, toggle: () => {} });

export const useDevMode = () => useContext(DevModeContext);

export function DevModeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [stored, setStored] = useState(false);

  // The home and search pages serve both audiences and follow the reader's last
  // choice. A doc page always follows its own address, so a shared link to a
  // developer page opens in developer mode.
  const shared = pathname === "/" || pathname.startsWith("/search");
  const dev = shared ? stored : isDevDoc(pathname);

  useEffect(() => {
    try {
      setStored(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      /* storage may be blocked */
    }
  }, []);

  const remember = (value: boolean) => {
    setStored(value);
    try {
      localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
    } catch {
      /* storage may be blocked */
    }
  };

  useEffect(() => {
    if (!shared) remember(isDevDoc(pathname));
  }, [pathname, shared]);

  useEffect(() => {
    document.documentElement.classList.toggle("dev-mode", dev);
  }, [dev]);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_CUSTOM_BASE_PATH || "";
    const prefetched = new Set<string>();
    const prefetch = (event: Event) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      const path = base && href.startsWith(base) ? href.slice(base.length) || "/" : href;
      if (prefetched.has(path)) return;
      prefetched.add(path);
      router.prefetch(path);
    };
    document.addEventListener("pointerover", prefetch);
    document.addEventListener("focusin", prefetch);
    return () => {
      document.removeEventListener("pointerover", prefetch);
      document.removeEventListener("focusin", prefetch);
    };
  }, [router]);

  const toggle = () => {
    remember(!dev);
    if (!shared) router.push(dev ? "/" : `/${DEV_SECTION}`);
  };

  return (
    <DevModeContext.Provider value={{ dev, toggle }}>
      {dev && <DevGears />}
      <SearchLauncher />
      {children}
      {dev && (
        <button
          type="button"
          className="dev-badge"
          onClick={toggle}
          aria-label="Leave developer mode"
        >
          <Cog className="dev-badge-cog" size={15} aria-hidden="true" />
          Developer mode
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </DevModeContext.Provider>
  );
}

export function DevModeSwitch({ className = "" }: { className?: string }) {
  const { dev, toggle } = useDevMode();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dev}
      onClick={toggle}
      className={`dev-switch ${className}`}
    >
      <Wrench size={15} aria-hidden="true" />
      <span>Developer docs</span>
      <span className="dev-switch-track" aria-hidden="true">
        <span className="dev-switch-knob" />
      </span>
    </button>
  );
}
