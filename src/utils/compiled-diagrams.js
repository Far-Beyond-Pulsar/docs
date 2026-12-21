import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { diagramHash } from "./diagram-hash";

let manifest;

export function loadCompiledDiagram(source, instance) {
  if (!manifest) {
    try {
      manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".generated", "mermaid.json"), "utf8"));
    } catch { manifest = {}; }
  }
  const hash = diagramHash(source);
  const entry = manifest[hash];
  if (!entry) return undefined;
  const prefix = "mermaid-" + hash.slice(0, 16);
  const instanceId = "mermaid-" + createHash("sha256").update(instance).digest("hex").slice(0, 16);
  return { svg: entry.svg.replaceAll(prefix, instanceId), width: entry.width, id: instanceId };
}
