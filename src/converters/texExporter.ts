import type { BlockNode, Citation, Conversation, ExportOptions, InlineNode } from "../types/conversation.js";
import { selectTurns } from "./docxExporter.js";

export function escapeLatex(text: string): string {
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/([&%$#_{}])/g, "\\$1")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function renderInlinesTex(inlines: InlineNode[]): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case "text":
          return escapeLatex(node.text).replace(/\n/g, " \\\\ ");
        case "bold":
          return `\\textbf{${renderInlinesTex(node.children)}}`;
        case "italic":
          return `\\emph{${renderInlinesTex(node.children)}}`;
        case "code":
          return `\\texttt{${escapeLatex(node.text)}}`;
        case "mathInline":
          return `$${node.tex}$`;
        case "link":
          return `\\href{${node.url}}{${escapeLatex(node.text)}}`;
        case "citation":
          return `\\cite{ref${node.index}}`;
      }
    })
    .join("");
}

function renderBlockTex(block: BlockNode, numberedEquations: boolean): string {
  switch (block.type) {
    case "heading": {
      const cmd = block.level === 1 ? "section" : block.level === 2 ? "subsection" : "subsubsection";
      return `\\${cmd}{${renderInlinesTex(block.inlines)}}`;
    }
    case "paragraph":
      return renderInlinesTex(block.inlines);
    case "mathBlock": {
      if (numberedEquations) {
        return `\\begin{equation}\n${block.tex}\n\\end{equation}`;
      }
      return `\\[\n${block.tex}\n\\]`;
    }
    case "code": {
      const lang = block.language && block.language !== "text" ? `[language=${block.language}]` : "";
      return `\\begin{lstlisting}${lang}\n${block.code}\n\\end{lstlisting}`;
    }
    case "table": {
      const colCount = Math.max(1, block.headers.length, ...block.rows.map((r) => r.length));
      const spec = "l".repeat(colCount);
      const lines: string[] = [
        "\\begin{table}[htbp]",
        "\\centering",
        `\\begin{tabular}{${spec}}`,
        "\\toprule",
      ];
      if (block.headers.length > 0) {
        lines.push(block.headers.map((h) => `\\textbf{${renderInlinesTex(h)}}`).join(" & ") + " \\\\");
        lines.push("\\midrule");
      }
      for (const row of block.rows) {
        const padded = Array.from({ length: colCount }, (_, i) => renderInlinesTex(row[i] || []));
        lines.push(padded.join(" & ") + " \\\\");
      }
      lines.push("\\bottomrule", "\\end{tabular}", "\\end{table}");
      return lines.join("\n");
    }
    case "list": {
      const env = block.ordered ? "enumerate" : "itemize";
      const items = block.items.map((it) => `  \\item ${renderInlinesTex(it)}`).join("\n");
      return `\\begin{${env}}\n${items}\n\\end{${env}}`;
    }
    case "blockquote":
      return `\\begin{quote}\n${block.blocks.map((b) => renderBlockTex(b, numberedEquations)).join("\n\n")}\n\\end{quote}`;
    case "hr":
      return "\\bigskip\\hrule\\bigskip";
  }
}

export const DEFAULT_LATEX_PREAMBLE = [
  "\\documentclass[11pt]{article}",
  "\\usepackage[utf8]{inputenc}",
  "\\usepackage[T1]{fontenc}",
  "\\usepackage{amsmath,amssymb,amsthm}",
  "\\usepackage{booktabs}",
  "\\usepackage{listings}",
  "\\usepackage{xcolor}",
  "\\usepackage[colorlinks=true,linkcolor=blue,urlcolor=blue]{hyperref}",
  "\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,frame=single,backgroundcolor=\\color{gray!8}}",
].join("\n");

export function exportToLatex(conversation: Conversation, options: ExportOptions): string {
  const turns = selectTurns(conversation, options);
  const numbered = options.equationNumbering !== false;
  const preamble = options.customLatexPreamble?.trim() || DEFAULT_LATEX_PREAMBLE;

  const lines: string[] = [
    "% Exported locally with TeXClip (100% browser-local, zero backend)",
    preamble,
    "",
    `\\title{${escapeLatex(conversation.title)}}`,
    `\\date{${conversation.extractedAt.slice(0, 10)}}`,
    "",
    "\\begin{document}",
  ];

  if (options.includeMetadata !== false) {
    lines.push("\\maketitle", "");
  }

  const collectedCitations: Citation[] = [];
  const seenUrls = new Set<string>();

  for (const turn of turns) {
    if (turns.length > 1) {
      const label = turn.role === "user" ? `Prompt ${turn.index}` : `Response ${turn.index}`;
      lines.push(`% --- ${label} ---`);
    }
    for (const block of turn.blocks) {
      lines.push(renderBlockTex(block, numbered), "");
    }
    for (const c of turn.citations) {
      if (!seenUrls.has(c.url)) {
        seenUrls.add(c.url);
        collectedCitations.push(c);
      }
    }
  }

  if (options.includeCitations !== false && collectedCitations.length > 0) {
    lines.push("\\begin{thebibliography}{99}");
    for (const c of collectedCitations) {
      lines.push(`\\bibitem{ref${c.index}} ${escapeLatex(c.title)}. \\url{${c.url}}`);
    }
    lines.push("\\end{thebibliography}", "");
  }

  lines.push("\\end{document}", "");
  return lines.join("\n");
}
