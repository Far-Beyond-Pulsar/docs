import { chromium } from "playwright";
import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { diagramHash } from "../src/utils/diagram-hash.js";
import { mermaidConfig, styleMermaidSource } from "../src/components/mermaidTheme.js";

const root = process.cwd();
const output = path.join(root, ".generated", "mermaid.json");
const diagrams = new Map();

async function scan(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await scan(file);
    else if (entry.name.endsWith(".md")) {
      const text = await fs.readFile(file, "utf8");
      for (const match of text.matchAll(/^[ \t]*```mermaid[ \t]*\r?\n([\s\S]*?)^[ \t]*```[ \t]*$/gm)) {
        const code = match[1].replace(/\r\n/g, "\n").trimEnd();
        const hash = diagramHash(code);
        if (!diagrams.has(hash)) diagrams.set(hash, { code, file });
      }
    }
  }
}

await scan(path.join(root, "public", "docs"));
await fs.mkdir(path.dirname(output), { recursive: true });

// Diagrams compiled before stay in the file: the site is built once for each documentation version, and
// most versions share their diagrams. Delete .generated/ after a change to the diagram theme.
let results = {};
try { results = JSON.parse(await fs.readFile(output, "utf8")); } catch { /* nothing compiled yet */ }
for (const hash of Object.keys(results)) diagrams.delete(hash);
if (!diagrams.size) {
  console.log("All Mermaid diagrams are already compiled.");
  process.exit(0);
}

const dist = path.join(root, "node_modules", "mermaid", "dist");
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/") {
      res.setHeader("Content-Type", "text/html");
      res.end("<!doctype html><html><body><div id='render-target'></div></body></html>");
      return;
    }
    const file = path.resolve(dist, "." + decodeURIComponent(req.url.split("?")[0]));
    if (!file.startsWith(dist + path.sep)) { res.writeHead(403).end(); return; }
    res.setHeader("Content-Type", file.endsWith(".css") ? "text/css" : "text/javascript");
    res.end(await fs.readFile(file));
  } catch { res.writeHead(404).end(); }
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.goto("http://127.0.0.1:" + server.address().port);
  // Label boxes are sized from the measured text, so measure with the font the
  // site draws them in. Without it, labels are cut off at their right edge.
  await page.addStyleTag({ url: "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=block" });
  const faces = await page.evaluate(() => Promise.all([400, 600, 700].map(weight => document.fonts.load(weight + " 15px Inter"))));
  if (faces.some(face => !face.length)) throw new Error("Inter did not load; diagram labels would be cut off.");
  await page.evaluate(async (config) => {
    const { default: mermaid } = await import("/mermaid.esm.min.mjs");
    mermaid.initialize(config);
    window.renderDiagram = async (id, source) => {
      const result = await mermaid.render(id, source);
      const element = new DOMParser().parseFromString(result.svg, "image/svg+xml").documentElement;
      return { svg: result.svg, width: Number(element.getAttribute("viewBox").split(/\s+/)[2]) };
    };
  }, mermaidConfig);
  const failures = [];
  for (const [hash, { code, file }] of diagrams) {
    try {
      results[hash] = await page.evaluate(({ id, source }) => window.renderDiagram(id, source), {
        id: "mermaid-" + hash.slice(0, 16),
        source: styleMermaidSource(code),
      });
      process.stdout.write(".");
    } catch (error) {
      failures.push({ file: path.relative(root, file), error: error.message.split("\n")[0] });
      console.warn("\nUnable to compile diagram in", path.relative(root, file), error.message.split("\n")[0]);
    }
  }
  await fs.writeFile(output, JSON.stringify(results));
  console.log(`\nCompiled ${diagrams.size - failures.length}/${diagrams.size} new Mermaid diagrams.`);
  if (failures.length) {
    console.warn("Fix the invalid diagrams before deploying.");
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  server.close();
}
