# Pulsar documentation

The documentation site for the [Pulsar](https://github.com/Far-Beyond-Pulsar/Pulsar-Native) game engine: user guides for building games and engine development docs for people working on Pulsar itself. It is a Next.js static site exported to GitHub Pages.

## Run it

Node 26 is required (`.nvmrc`).

```bash
npm ci
npm run dev        # http://localhost:3000
npm run build      # static site in out/
```

The build generates page metadata, the navigation structure, the search index and legacy redirects before exporting the site.

## Pages

Pages are Markdown files under `public/docs/`. A file at `public/docs/guides/game-dev/audio.md` becomes `/docs/guides/game-dev/audio`. An `index.md` in a folder is that folder's landing page, such as `/docs/guides/game-dev`.

Each page starts with a header:

```yaml
---
title: Your First Project
description: Create a project from scratch or start from a template.
category: getting-started
position: 3          # order also works; lower comes first
icon: FolderPlus     # a Lucide icon name
lastUpdated: "2026-12-30"
tags: []
related: []
---
```

A folder's `index.md` sets the section's title, description, icon, order and `collapsed` state. Developer docs live under `public/docs/engine-dev/`; everything else is for users.

## Markdown

- Headings, tables, lists, task lists and code blocks work.
- Fenced code blocks are highlighted with Shiki; a language name adds its label.
- ```mermaid blocks render with Mermaid and open zoomable.
- Pictures go in `public/assets/` and are linked as `/docs/assets/<path>`.
- Links to `.md` files become page routes.
- Use `::: note` boxes for highlighted notes (`note`, `info`, `warning`, and so on).

## Checks

```bash
npm run lint           # oxlint
npm run knip           # unused files and exports
npm run format:check   # formatting (npm run format fixes)
npm run typecheck      # TypeScript
npm run build          # static build and generated files
```

CI (`.github/workflows/nextjs.yml`) runs these checks, builds every version with `node scripts/build-versions.mjs` and deploys `site/` to GitHub Pages. It runs on pushes to `main`, hourly for new releases, and manually.

## Versions

`node scripts/build-versions.mjs` builds `site/`: the newest release at `/docs`, `main` at `/docs/next`, older versions at `/docs/<version>`, and the version list at `/docs/versions.json`. Each version uses the site code in this checkout and its own `public/docs` and `public/assets` from its release commit (or `release/<version>` branch).

To try it without a release:

```bash
DOCS_VERSIONS="0.5.0=HEAD,0.4.0=HEAD~1" node scripts/build-versions.mjs
```
