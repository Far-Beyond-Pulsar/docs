import {
  ChevronRight,
  Container,
  Database,
  File,
  FileCode,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
} from "lucide-react";
import DirTreeShell from "./DirTreeShell";

function getFileIcon(name) {
  const ext = name.split(".").pop()?.toLowerCase();
  let icon = "FileCode";
  let color = "#9CA3AF";
  if (["json"].includes(ext)) [icon, color] = ["FileJson", "#FFA500"];
  else if (["yaml", "yml", "toml", "txt"].includes(ext)) [icon, color] = ["FileText", "#9CA3AF"];
  else if (["md", "mdx"].includes(ext)) [icon, color] = ["FileText", "#A3A3A3"];
  else if (ext === "sql") [icon, color] = ["Database", "#4285F4"];
  else if (ext === "dockerfile") [icon, color] = ["Container", "#2496ED"];
  else if (["js", "mjs", "cjs"].includes(ext)) color = "#F7DF1E";
  else if (["jsx", "tsx"].includes(ext)) color = "#61DAFB";
  else if (ext === "ts") color = "#3178C6";
  else if (["py", "pyc", "pyd", "pyw"].includes(ext)) color = "#FFD43B";
  else if (ext === "rs") color = "#CE422B";
  else if (ext === "go") color = "#00ADD8";
  else if (["c", "h"].includes(ext)) color = "#A8B9CC";
  else if (["cpp", "cxx", "cc", "hpp"].includes(ext)) color = "#659AD2";
  else if (["html", "htm"].includes(ext)) color = "#E34F26";
  else if (["css", "scss", "sass"].includes(ext)) color = ext === "css" ? "#1572B6" : "#CF649A";
  else if (ext === "vue") color = "#4FC08D";
  else if (ext === "php") color = "#8892BF";
  else if (ext === "rb") color = "#FF6B6B";
  else if (ext === "java") color = "#FF8C00";
  else if (ext === "kt") color = "#A97BFF";
  else if (ext === "swift") color = "#FA7343";
  else if (ext === "cs") color = "#68217A";
  else if (ext === "lua") color = "#51A0CF";
  else if (["xml"].includes(ext)) color = "#FF6600";
  else if (["sh", "bash"].includes(ext)) color = "#4EAA25";
  else if (["ps1", "bat"].includes(ext)) color = "#5391FE";
  else if (["wgsl", "glsl", "hlsl"].includes(ext)) color = "#FF69B4";
  if (name.startsWith(".git")) [icon, color] = ["GitBranch", "#F05032"];
  const icons = {
    ChevronRight,
    Container,
    Database,
    File,
    FileCode,
    FileJson,
    FileText,
    Folder,
    FolderOpen,
    GitBranch,
  };
  const Icon = icons[icon];
  return Icon ? <Icon className="w-4 h-4" style={{ color }} /> : null;
}

function parseDirTree(content) {
  const lines = content.trim().split("\n");
  const root = { name: "", children: [], isFolder: true };
  const stack = [{ node: root, depth: -1 }];

  for (const line of lines) {
    if (!line.trim()) continue;
    const trimmed = line.trimStart();
    const depth = Math.floor((line.length - trimmed.length) / 2);
    let name = trimmed.replace(/^[-*•]\s*/, "");
    let defaultCollapsed = false;
    if (name.startsWith("!")) {
      defaultCollapsed = true;
      name = name.substring(1).trim();
    }
    let isFolder = name.endsWith("/");
    if (isFolder) name = name.slice(0, -1);
    let fileLink = null;
    if (!isFolder && name.includes(" -> ")) {
      const parts = name.split(" -> ");
      name = parts[0].trim();
      fileLink = parts[1].trim();
    }
    if (!name) continue;
    const node = { name, children: [], isFolder, defaultCollapsed, fileLink };
    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) stack.pop();
    if (stack.length > 0) stack[stack.length - 1].node.children.push(node);
    stack.push({ node, depth });
  }
  return root.children;
}

function TreeNodes({ nodes }) {
  return nodes.map((node) => <TreeNode key={`${node.name}-${node.fileLink ?? ""}`} node={node} />);
}

function TreeNode({ node }) {
  if (node.isFolder) {
    return (
      <details className="dirtree-details" open={!node.defaultCollapsed}>
        <summary className="dirtree-row">
          <span className="dirtree-chevron">
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
          <span className="dirtree-icon-closed">
            <Folder className="w-4 h-4" style={{ color: "#7c3aed" }} />
          </span>
          <span className="dirtree-icon-open">
            <FolderOpen className="w-4 h-4" style={{ color: "#7c3aed" }} />
          </span>
          <span style={{ color: "#7c3aed", fontWeight: 500 }}>{node.name}</span>
        </summary>
        {node.children.length > 0 && (
          <div style={{ marginLeft: "1.5rem" }}>
            <TreeNodes nodes={node.children} />
          </div>
        )}
      </details>
    );
  }
  const content = (
    <>
      <span style={{ width: 14, display: "inline-block" }} />
      <span style={{ display: "flex", alignItems: "center" }}>{getFileIcon(node.name)}</span>
      <span
        style={{
          color: node.fileLink ? "#58a6ff" : "#e6edf3",
          textDecoration: node.fileLink ? "underline" : "none",
          textDecorationStyle: node.fileLink ? "dotted" : "none",
        }}
      >
        {node.name}
      </span>
    </>
  );
  if (node.fileLink) {
    return (
      <button
        type="button"
        className="dirtree-row dirtree-file-link"
        data-file-url={node.fileLink}
        data-file-name={node.name}
      >
        {content}
      </button>
    );
  }
  return <div className="dirtree-row">{content}</div>;
}

export default function DirTree({ content }) {
  const tree = parseDirTree(content);
  return (
    <DirTreeShell>
      <TreeNodes nodes={tree} />
    </DirTreeShell>
  );
}
