import type { BlockNode, Citation, Conversation, ExportOptions, InlineNode } from "../types/conversation.js";
import { selectTurns } from "./docxExporter.js";

function renderInlinesMd(inlines: InlineNode[]): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.text;
        case "bold":
          return `**${renderInlinesMd(node.children)}**`;
        case "italic":
          return `*${renderInlinesMd(node.children)}*`;
        case "code":
          return `\`${node.text}\``;
        case "mathInline":
          return `$${node.tex}$`;
        case "link":
          return `[${node.text}](${node.url})`;
        case "citation":
          return `[[${node.index}]](${node.url})`;
      }
    })
    .join("");
}

function escapeTableCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim();
}

function renderBlockMd(block: BlockNode): string {
  switch (block.type) {
    case "heading":
      return `${"#".repeat(block.level)} ${renderInlinesMd(block.inlines)}`;
    case "paragraph":
      return renderInlinesMd(block.inlines);
    case "mathBlock":
      return `$$\n${block.tex}\n$$`;
    case "code":
      return `\`\`\`${block.language || ""}\n${block.code}\n\`\`\``;
    case "table": {
      const colCount = Math.max(1, block.headers.length, ...block.rows.map((r) => r.length));
      const headerCells = Array.from({ length: colCount }, (_, i) =>
        escapeTableCell(renderInlinesMd(block.headers[i] || []))
      );
      const sep = Array.from({ length: colCount }, () => "---");
      const out = [
        `| ${headerCells.join(" | ")} |`,
        `| ${sep.join(" | ")} |`,
      ];
      for (const row of block.rows) {
        const cells = Array.from({ length: colCount }, (_, i) =>
          escapeTableCell(renderInlinesMd(row[i] || []))
        );
        out.push(`| ${cells.join(" | ")} |`);
      }
      return out.join("\n");
    }
    case "list":
      return block.items
        .map((item, idx) => `${block.ordered ? `${idx + 1}.` : "-"} ${renderInlinesMd(item)}`)
        .join("\n");
    case "blockquote":
      return block.blocks
        .map((b) => renderBlockMd(b).split("\n").map((l) => `> ${l}`).join("\n"))
        .join("\n>\n");
    case "hr":
      return "---";
  }
}

export function exportToMarkdown(conversation: Conversation, options: ExportOptions): string {
  const turns = selectTurns(conversation, options);
  const parts: string[] = [];

  if (options.includeMetadata !== false) {
    const tags = options.obsidianTags?.length ? options.obsidianTags : ["ai-research", conversation.platform, "texclip"];
    const yaml = [
      "---",
      `title: "${conversation.title.replace(/"/g, '\\"')}"`,
      `source: ${conversation.platform}`,
      `url: "${conversation.url}"`,
      `exported: ${conversation.extractedAt.slice(0, 10)}`,
      `tags: [${tags.join(", ")}]`,
      "---",
      "",
    ].join("\n");
    parts.push(yaml);
    parts.push(`# ${conversation.title}`, "");
  }

  const collectedCitations: Citation[] = [];
  const seenUrls = new Set<string>();

  for (const turn of turns) {
    if (turns.length > 1) {
      const label = turn.role === "user" ? `## Prompt #${turn.index}` : `## Assistant #${turn.index}`;
      parts.push(label, "");
    }
    for (const block of turn.blocks) {
      parts.push(renderBlockMd(block), "");
    }
    for (const c of turn.citations) {
      if (!seenUrls.has(c.url)) {
        seenUrls.add(c.url);
        collectedCitations.push(c);
      }
    }
  }

  if (options.includeCitations !== false && collectedCitations.length > 0) {
    parts.push("## References", "");
    for (const c of collectedCitations) {
      parts.push(`- [${c.index}] [${c.title}](${c.url})`);
    }
    parts.push("");
  }

  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
