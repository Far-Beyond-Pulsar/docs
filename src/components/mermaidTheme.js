const mix = (color, ratio) => {
  const hex = color.slice(1);
  const rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  const base = [16, 20, 25];
  return "#" + rgb.map((channel, i) => Math.round(base[i] * (1 - ratio) + channel * ratio).toString(16).padStart(2, "0")).join("");
};

export const mermaidConfig = {
  startOnLoad: false,
  theme: "base",
  securityLevel: "loose",
  fontFamily: "Inter, system-ui, sans-serif",
  themeVariables: {
    darkMode: true,
    background: "#080a0d",
    primaryColor: "#141b23",
    primaryTextColor: "#e7ecf2",
    primaryBorderColor: "#526273",
    secondaryColor: "#19242e",
    secondaryTextColor: "#e7ecf2",
    tertiaryColor: "#151b22",
    tertiaryTextColor: "#e7ecf2",
    lineColor: "#8294a7",
    textColor: "#b3bdc8",
    clusterBkg: "#101419",
    clusterBorder: "#344150",
    edgeLabelBackground: "#101419",
    nodeBorder: "#526273",
    mainBkg: "#141b23",
    fontSize: "15px",
    actorBkg: "#141b23",
    actorBorder: "#526273",
    actorTextColor: "#e7ecf2",
    signalColor: "#91d7ff",
    signalTextColor: "#e7ecf2",
    noteBkgColor: "#19242e",
    noteTextColor: "#e7ecf2",
    noteBorderColor: "#526273",
    activationBkgColor: "#253544",
    activationBorderColor: "#526273",
    pieStrokeColor: "#080a0d",
    pieStrokeWidth: "2px",
  },
  flowchart: {
    htmlLabels: true,
    curve: "monotoneY",
    nodeSpacing: 28,
    rankSpacing: 38,
    padding: 16,
    useMaxWidth: false,
  },
  themeCSS: `
    .node rect, .node polygon { stroke-width: 1.2px; }
    .node rect { rx: 6px; ry: 6px; }
    .cluster rect { rx: 8px; ry: 8px; stroke-width: 1px; }
    .edgePath path, .flowchart-link { stroke-width: 1.5px; }
    .cluster-label { font-weight: 600; }
    .label, .nodeLabel { line-height: 1.45; }
  `,
};

// Keep authored category colors distinguishable with dark fills and lighter outlines.
function styleDeclaration(line) {
  if (!/^[ \t]*(?:style|classDef)[ \t]+/.test(line)) return line;
  const fill = line.match(/\bfill[ \t]*:[ \t]*(#[0-9a-f]{6})(?![0-9a-f])/i);
  if (!fill) return line;

  const terminator = line.trimEnd().endsWith(";") ? ";" : "";
  let declaration = line.trimEnd().replace(/;$/, "");
  declaration = declaration.replace(fill[0], "fill:" + mix(fill[1], 0.18));
  const border = "stroke:" + mix(fill[1], 0.60);
  declaration = /\bstroke[ \t]*:/.test(declaration)
    ? declaration.replace(/\bstroke[ \t]*:[ \t]*[^,;\s]+/, border)
    : declaration + "," + border;
  declaration = /\bcolor[ \t]*:/.test(declaration)
    ? declaration.replace(/\bcolor[ \t]*:[ \t]*[^,;\s]+/, "color:#e7ecf2")
    : declaration + ",color:#e7ecf2";
  return declaration + terminator;
}

export function styleMermaidSource(source) {
  return source
    .replace(/"([^"\r\n]*\\n[^"\r\n]*)"/g, (_, label) => '"' + label.replace(/\\n/g, "<br/>") + '"')
    .split(/\r\n|\n|\r/)
    .map(styleDeclaration)
    .join("\n");
}
