const mix = (color, ratio) => {
  const hex = color.slice(1);
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const base = [16, 20, 25];
  return (
    "#" +
    rgb
      .map((channel, i) =>
        Math.round(base[i] * (1 - ratio) + channel * ratio)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
};

// Keep authored category colors distinguishable with dark fills and lighter outlines.
function styleDeclaration(line) {
  if (!/^[ \t]*(?:style|classDef)[ \t]+/.test(line)) return line;
  const fill = line.match(/\bfill[ \t]*:[ \t]*(#[0-9a-f]{6})(?![0-9a-f])/i);
  if (!fill) return line;

  const terminator = line.trimEnd().endsWith(";") ? ";" : "";
  let declaration = line.trimEnd().replace(/;$/, "");
  declaration = declaration.replace(fill[0], "fill:" + mix(fill[1], 0.18));
  const border = "stroke:" + mix(fill[1], 0.6);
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
