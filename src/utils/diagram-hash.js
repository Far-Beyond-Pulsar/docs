import { createHash } from "node:crypto";

export function diagramHash(code) {
  return createHash("sha256").update(code.replace(/\r\n/g, "\n").trimEnd()).digest("hex");
}
