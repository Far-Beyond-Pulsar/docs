/**
 * Builds the whole site: one set of pages for each production version of Pulsar, and one for main.
 *
 *   node scripts/build-versions.mjs plan     print what would be built, as JSON (versions.json)
 *   node scripts/build-versions.mjs changed  print "true" if the live site was built from something else
 *   node scripts/build-versions.mjs          build it into site/
 *
 *   /docs          the newest production version
 *   /docs/next     main
 *   /docs/0.4.0    that version; for the newest one, redirects to /docs
 *
 * Before the first release there is one set of pages, main at /docs, listed as "indev".
 *
 * A production version is a published release of Pulsar-Native. Its pages are the docs commit which that
 * release pins, or the branch release/<version> of this repository if there is one: that is where a small
 * fix for a version that is already out goes. The code of the site always comes from the checkout.
 *
 * Building replaces public/docs and public/assets in the checkout and restores them at the end, so it
 * refuses to start while they have changes.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Releases before this one have no documentation of their own.
const FIRST = "0.4.0";
// GitHub Pages holds 1 GB. A version is about 110 MB, plus 80 MB of pictures shared by all of them.
const KEEP = 4;

const ENGINE = "Far-Beyond-Pulsar/Pulsar-Native";
const DOCS = "https://github.com/Far-Beyond-Pulsar/docs";
const LIVE = "https://pulsarnative.com/docs/versions.json";
const ROOT = "/docs";
const CONTENT = ["public/docs", "public/assets"];

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 1 << 28,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

// Through gh, which is on every runner and brings its own sign-in.
const github = (route) =>
  JSON.parse(
    execFileSync("gh", ["api", `repos/${ENGINE}/${route}`], {
      encoding: "utf8",
      maxBuffer: 1 << 28,
    }),
  );

function compare(a, b) {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** The published versions, newest first. A pre-release is none. */
function releasedVersions() {
  const versions = [];
  for (let page = 1; ; page++) {
    const releases = github(`releases?per_page=100&page=${page}`);
    for (const { tag_name: tag, draft, prerelease } of releases) {
      const version = /^v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
      if (version && !draft && !prerelease && compare(version, FIRST) >= 0) versions.push(version);
    }
    if (releases.length < 100) return versions.sort(compare).reverse();
  }
}

/** The list the site's version menu shows, with the commit each entry is built from. */
function plan() {
  // For trying the site before there is a release: "0.5.0=<commit>,0.4.0=<commit>", newest first.
  const pretend = process.env.DOCS_VERSIONS?.split(",").map((entry) => entry.split("="));
  const branches = new Map(
    git("ls-remote", "--heads", "origin", "main", "release/*")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\t"))
      .map(([commit, ref]) => [ref.replace("refs/heads/", ""), commit]),
  );
  const next = pretend ? git("rev-parse", "HEAD") : branches.get("main");
  const released = pretend ? pretend.map(([version]) => version) : releasedVersions();
  if (!released.length)
    return { versions: [{ name: "next", label: "indev", url: ROOT, commit: next }] };

  const versions = [];
  for (const [index, version] of released.entries()) {
    const commit =
      pretend?.[index][1] ??
      branches.get(`release/${version}`) ??
      github(`contents/docs?ref=v${version}`).sha;
    if (index < KEEP) {
      versions.push({
        name: version,
        label: index ? version : `${version} (newest release)`,
        url: index ? `${ROOT}/${version}` : ROOT,
        commit,
      });
    } else {
      versions.push({
        name: version,
        label: `${version} (on GitHub)`,
        external: true,
        commit,
        url: `${DOCS}/tree/${commit}/public/docs`,
      });
    }
  }
  versions.splice(1, 0, {
    name: "next",
    label: "next (not released)",
    url: `${ROOT}/next`,
    commit: next,
  });
  return { versions };
}

/** Path -> hash of every picture a commit has. */
function pictures(commit) {
  const files = new Map();
  for (const line of git("ls-tree", "-r", commit, "--", "public/assets")
    .split("\n")
    .filter(Boolean)) {
    const [, hash, file] = /^\d+ blob (\w+)\t(.*)$/.exec(line);
    files.set(file.slice("public/assets/".length), hash);
  }
  return files;
}

function markdownFiles(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

/**
 * Pages name pictures as /docs/assets/<file>, which is the newest release's set. A picture that is the same
 * there is not stored again. One that differs, or is gone, stays with this version, and its pages point to it.
 */
function separatePictures(entry, own, shared) {
  const kept = new Set(
    [...own.keys()].filter((file) => file.includes("/") && own.get(file) !== shared.get(file)),
  );
  for (const file of markdownFiles("public/docs")) {
    const text = fs.readFileSync(file, "utf8");
    const changed = text.replace(/\/docs\/assets\/([^\s)"'?#]+)/g, (all, picture) =>
      kept.has(decodeURI(picture)) ? `${entry.url}/assets/${picture}` : all,
    );
    if (changed !== text) fs.writeFileSync(file, changed);
  }
  for (const file of own.keys()) {
    if (file.includes("/") && !kept.has(file)) fs.rmSync(path.join("public/assets", file));
  }
}

function run(script, env) {
  execFileSync("npm", ["run", script], { stdio: "inherit", env: { ...process.env, ...env } });
}

function build(entry, isRoot, shared, logo) {
  console.log(`\n=== ${entry.name}, from ${entry.commit}, for ${entry.url}`);
  for (const folder of [...CONTENT, "public/guides", "out"])
    fs.rmSync(folder, { recursive: true, force: true });
  git("restore", `--source=${entry.commit}`, "--worktree", "--", ...CONTENT);
  if (!fs.existsSync("public/assets/pulsar.webp"))
    fs.writeFileSync("public/assets/pulsar.webp", logo);
  if (!isRoot) separatePictures(entry, pictures(entry.commit), shared);

  run("build", {
    NEXT_PUBLIC_CUSTOM_BASE_PATH: entry.url,
    NEXT_PUBLIC_DOCS_VERSION: entry.name,
    DOCS_NOINDEX: isRoot ? "" : "1",
  });
  const target = path.join("site", entry.url.slice(ROOT.length));
  // The raw pages and the redirects from old addresses belong to the root only.
  if (!isRoot) fs.rmSync("out/docs", { recursive: true, force: true });
  fs.cpSync("out", target, { recursive: true });
}

/** The newest version's own address leads to the root until a newer version takes its place there. */
function redirectNewest(version) {
  const pages = fs
    .readdirSync("out", { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
    .map((entry) =>
      path.relative("out", path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"),
    )
    .filter((file) => !/^(docs|guides\/.*\/index\.html|_not-found|404)/.test(file));
  for (const file of pages) {
    const route = file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
    const url = `${ROOT}/${route}`.replace(/\/$/, "");
    const target = path.join("site", version, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(
      target,
      `<!DOCTYPE html><meta charset="utf-8"><title>Redirecting</title>` +
        `<link rel="canonical" href="${url}"><meta http-equiv="refresh" content="0; url=${url}">` +
        `<script>location.replace("${url}" + location.hash)</script><a href="${url}">${url}</a>\n`,
    );
  }
}

async function main() {
  const wanted = plan();
  const command = process.argv[2];
  if (command === "plan") {
    console.log(JSON.stringify(wanted, null, 2));
    return;
  }
  if (command === "changed") {
    const live = await fetch(LIVE, { cache: "no-store" }).then(
      (r) => (r.ok ? r.json() : {}),
      () => ({}),
    );
    console.log(JSON.stringify(live.versions) !== JSON.stringify(wanted.versions));
    return;
  }

  if (git("status", "--porcelain", "--", ...CONTENT))
    throw new Error("public/docs or public/assets has changes");
  const entries = wanted.versions.filter((entry) => !entry.external);
  for (const { commit } of entries) {
    try {
      git("cat-file", "-e", commit);
    } catch {
      git("fetch", "-q", "--depth=1", "origin", commit);
    }
  }

  fs.rmSync("site", { recursive: true, force: true });
  const shared = pictures(entries[0].commit);
  const logo = fs.readFileSync("public/assets/pulsar.webp");
  try {
    // The root last: `out` then still holds its pages for the redirects.
    for (const entry of entries.slice(1)) build(entry, false, shared, logo);
    build(entries[0], true, shared, logo);
    if (entries.length > 1) redirectNewest(entries[0].name);
  } finally {
    for (const folder of CONTENT) fs.rmSync(folder, { recursive: true, force: true });
    git("restore", "--", ...CONTENT);
  }
  fs.writeFileSync("site/versions.json", JSON.stringify(wanted, null, 2));
}

await main();
