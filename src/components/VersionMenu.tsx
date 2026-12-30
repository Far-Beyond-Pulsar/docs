'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** One entry of versions.json, which scripts/build-versions.mjs writes. */
interface DocsVersion {
  name: string;
  label: string;
  /** Where the version is served, or its page on GitHub if the site no longer holds it. */
  url: string;
  external?: boolean;
}

const ROOT = '/docs';
const CURRENT = process.env.NEXT_PUBLIC_DOCS_VERSION || '';

export default function VersionMenu() {
  const pathname = usePathname();
  const [versions, setVersions] = useState<DocsVersion[]>([]);

  useEffect(() => {
    if (!CURRENT) return;
    // The list belongs to the whole site, so an old version also offers the newer ones.
    fetch(`${ROOT}/versions.json`)
      .then(response => (response.ok ? response.json() : { versions: [] }))
      .then(data => setVersions(data.versions))
      .catch(() => { /* the page works without the menu */ });
  }, []);

  if (versions.length < 2) return null;

  const open = async (name: string) => {
    const version = versions.find(entry => entry.name === name);
    if (!version) return;
    if (version.external) {
      window.location.assign(version.url);
      return;
    }
    // Stay on the same page if that version has it.
    const page = version.url + (pathname === '/' ? '' : pathname);
    const found = await fetch(page, { method: 'HEAD' }).then(response => response.ok, () => false);
    window.location.assign(found ? page : version.url);
  };

  const released = versions.find(entry => entry.url === ROOT);

  return (
    <div className="mb-5">
      <label className="flex items-center justify-between gap-3 text-sm text-muted">
        Version
        <select
          value={CURRENT}
          onChange={event => open(event.target.value)}
          className="min-w-0 flex-1 cursor-pointer rounded-md border border-divider bg-background px-2 py-1.5 text-gray-100"
        >
          {versions.map(version => (
            <option key={version.name} value={version.name}>{version.label}</option>
          ))}
        </select>
      </label>
      {released && released.name !== CURRENT && (
        <p className="mt-2 text-xs text-muted">
          {CURRENT === 'next'
            ? 'These pages describe work that is not released yet. '
            : 'These pages describe an older version. '}
          <button type="button" onClick={() => open(released.name)} className="cursor-pointer text-accent hover:underline" style={{ fontSize: "inherit" }}>
            Go to {released.name}
          </button>
        </p>
      )}
    </div>
  );
}
