import type { BlockNode, Citation, InlineNode, TurnStats } from "../types/conversation.js";
import { extractLatexFromElement, splitTextWithInlineMath } from "./latexExtract.js";

const IGNORED_TAGS = new Set(["button", "svg", "style", "script", "noscript", "iframe", "template"]);
const UI_CLUTTER_CLASSES = [
  "copy-button",
  "code-copy",
  "sr-only",
  "visually-hidden",
  "katex-html",
  "MJX_Assistive_MathML",
];

function isIgnoredElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === "script" && el.getAttribute("type")?.startsWith("math/tex")) {
    return false;
  }
  if (IGNORED_TAGS.has(tag)) return true;
  if (el.getAttribute("aria-hidden") === "true" && !el.classList.contains("katex") && !el.classList.contains("katex-display")) {
    // Allow katex-mathml / annotation inside katex, ignore purely decorative aria-hidden nodes
    if (!el.querySelector('annotation[encoding="application/x-tex"]')) {
      return true;
    }
  }
  for (const cls of UI_CLUTTER_CLASSES) {
    if (el.classList.contains(cls)) return true;
  }
  return false;
}

export interface CitationCollector {
  list: Citation[];
  urlToIndex: Map<string, number>;
  add(url: string, title?: string): number;
}

export function createCitationCollector(): CitationCollector {
  const list: Citation[] = [];
  const urlToIndex = new Map<string, number>();
  return {
    list,
    urlToIndex,
    add(url: string, title?: string): number {
      const normalized = url.trim();
      const existing = urlToIndex.get(normalized);
      if (existing !== undefined) return existing;
      const index = list.length + 1;
      let domain: string | undefined;
      try {
        domain = new URL(normalized).hostname.replace(/^www\./, "");
      } catch {
        domain = undefined;
      }
      list.push({
        index,
        title: (title && title.trim()) || domain || normalized,
        url: normalized,
        domain,
      });
      urlToIndex.set(normalized, index);
      return index;
    },
  };
}

function isCitationAnchor(el: Element): boolean {
  if (el.tagName.toLowerCase() !== "a") return false;
  const href = el.getAttribute("href") || "";
  if (!href.startsWith("http")) return false;
  if (
    el.classList.contains("citation") ||
    el.hasAttribute("data-citation") ||
    el.getAttribute("data-testid")?.includes("citation") ||
    el.closest("sup") !== null
  ) {
    return true;
  }
  const text = (el.textContent || "").trim();
  // Perplexity / ChatGPT numeric pill citations like "1", "[2]"
  if (/^\[?\d{1,3}\]?$/.test(text)) {
    return true;
  }
  return false;
}

export function parseInlines(node: Node, citations: CitationCollector): InlineNode[] {
  const out: InlineNode[] = [];

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      // Text node
      const raw = child.textContent || "";
      if (raw) {
        out.push(...splitTextWithInlineMath(raw));
      }
      continue;
    }

    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if (isIgnoredElement(el)) continue;

    // Math container
    const math = extractLatexFromElement(el);
    if (math) {
      out.push({ type: "mathInline", tex: math.tex });
      continue;
    }

    const tag = el.tagName.toLowerCase();

    if (tag === "br") {
      out.push({ type: "text", text: "\n" });
      continue;
    }

    if (tag === "code") {
      const text = el.textContent || "";
      if (text) out.push({ type: "code", text });
      continue;
    }

    if (tag === "strong" || tag === "b") {
      const children = parseInlines(el, citations);
      if (children.length) out.push({ type: "bold", children });
      continue;
    }

    if (tag === "em" || tag === "i") {
      const children = parseInlines(el, citations);
      if (children.length) out.push({ type: "italic", children });
      continue;
    }

    if (tag === "a") {
      const href = el.getAttribute("href") || "";
      const text = (el.textContent || "").trim();
      const title = el.getAttribute("title") || el.getAttribute("aria-label") || text;
      if (isCitationAnchor(el)) {
        const idx = citations.add(href, title);
        out.push({ type: "citation", index: idx, url: href, title });
      } else if (href && href.startsWith("http")) {
        out.push({ type: "link", text: text || href, url: href });
      } else if (text) {
        out.push({ type: "text", text });
      }
      continue;
    }

    if (tag === "sup") {
      const link = el.querySelector("a[href^='http']");
      if (link) {
        const href = link.getAttribute("href") || "";
        const title = link.getAttribute("title") || link.getAttribute("aria-label") || (link.textContent || "").trim();
        const idx = citations.add(href, title);
        out.push({ type: "citation", index: idx, url: href, title });
        continue;
      }
    }

    // Recurse into spans / inline wrappers
    out.push(...parseInlines(el, citations));
  }

  return normalizeInlines(out);
}

function normalizeInlines(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];
  for (const n of nodes) {
    if (n.type === "text") {
      const cleaned = n.text.replace(/[ \t\r]+/g, " ");
      if (!cleaned) continue;
      const prev = merged[merged.length - 1];
      if (prev && prev.type === "text") {
        prev.text += cleaned;
      } else {
        merged.push({ type: "text", text: cleaned });
      }
    } else {
      merged.push(n);
    }
  }
  if (merged.length > 0 && merged[0].type === "text") {
    merged[0].text = merged[0].text.replace(/^\s+/, "");
    if (!merged[0].text) merged.shift();
  }
  if (merged.length > 0) {
    const last = merged[merged.length - 1];
    if (last.type === "text") {
      last.text = last.text.replace(/\s+$/, "");
      if (!last.text) merged.pop();
    }
  }
  return merged;
}

function extractCodeBlock(preEl: Element): { language: string; code: string } {
  const codeEl = preEl.querySelector("code") || preEl;
  let language = "";

  // Check class="language-python" or "hljs language-ts"
  const className = codeEl.getAttribute("class") || preEl.getAttribute("class") || "";
  const langMatch = className.match(/(?:language|lang)-([a-zA-Z0-9_+#.-]+)/i);
  if (langMatch) {
    language = langMatch[1].toLowerCase();
  }

  // Check data-language attribute
  if (!language) {
    language = (
      codeEl.getAttribute("data-language") ||
      preEl.getAttribute("data-language") ||
      ""
    ).toLowerCase();
  }

  // Check ChatGPT/Claude code block header bar sibling or child
  if (!language) {
    const header = preEl.querySelector('[class*="header"] span, [data-testid="code-language"]');
    const candidate = (header?.textContent || "").trim().toLowerCase();
    if (candidate && /^[a-z0-9_+#.-]{1,20}$/.test(candidate) && candidate !== "copy" && candidate !== "copy code") {
      language = candidate;
    }
  }

  const rawCode = (codeEl.textContent || "").replace(/\r\n/g, "\n").replace(/\n$/, "");
  return { language: language || "text", code: rawCode };
}

function extractTable(tableEl: Element, citations: CitationCollector): BlockNode {
  const headers: InlineNode[][] = [];
  const rows: InlineNode[][][] = [];

  const theadRows = Array.from(tableEl.querySelectorAll("thead tr"));
  const tbodyRows = Array.from(tableEl.querySelectorAll("tbody tr"));
  const allRows = theadRows.length || tbodyRows.length ? [] : Array.from(tableEl.querySelectorAll("tr"));

  if (theadRows.length > 0) {
    const cells = Array.from(theadRows[0].querySelectorAll("th, td"));
    for (const cell of cells) {
      headers.push(parseInlines(cell, citations));
    }
    for (const tr of tbodyRows) {
      const rowCells = Array.from(tr.querySelectorAll("td, th")).map((c) => parseInlines(c, citations));
      if (rowCells.length) rows.push(rowCells);
    }
  } else if (allRows.length > 0) {
    const firstCells = Array.from(allRows[0].querySelectorAll("th, td"));
    const isHeader = allRows[0].querySelector("th") !== null;
    if (isHeader) {
      for (const c of firstCells) headers.push(parseInlines(c, citations));
      for (const tr of allRows.slice(1)) {
        rows.push(Array.from(tr.querySelectorAll("td, th")).map((c) => parseInlines(c, citations)));
      }
    } else {
      for (const tr of allRows) {
        rows.push(Array.from(tr.querySelectorAll("td, th")).map((c) => parseInlines(c, citations)));
      }
    }
  }

  return { type: "table", headers, rows };
}

function parseDisplayMathText(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith("\\[") && trimmed.endsWith("\\]") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  return null;
}

export function parseElementToBlocks(root: Element, citations: CitationCollector): BlockNode[] {
  const blocks: BlockNode[] = [];

  const walk = (container: Element) => {
    for (const child of Array.from(container.childNodes)) {
      if (child.nodeType === 3) {
        const txt = (child.textContent || "").trim();
        if (!txt) continue;
        const displayTex = parseDisplayMathText(txt);
        if (displayTex) {
          blocks.push({ type: "mathBlock", tex: displayTex });
        } else {
          const inlines = splitTextWithInlineMath(txt);
          if (inlines.length) blocks.push({ type: "paragraph", inlines });
        }
        continue;
      }

      if (child.nodeType !== 1) continue;
      const el = child as Element;
      if (isIgnoredElement(el)) continue;

      // Display math container
      const math = extractLatexFromElement(el);
      if (math) {
        if (math.display) {
          blocks.push({ type: "mathBlock", tex: math.tex });
        } else {
          blocks.push({ type: "paragraph", inlines: [{ type: "mathInline", tex: math.tex }] });
        }
        continue;
      }

      const tag = el.tagName.toLowerCase();

      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag[1]) as 1 | 2 | 3 | 4 | 5 | 6;
        const inlines = parseInlines(el, citations);
        if (inlines.length) blocks.push({ type: "heading", level, inlines });
        continue;
      }

      if (tag === "pre") {
        const { language, code } = extractCodeBlock(el);
        blocks.push({ type: "code", language, code });
        continue;
      }

      if (tag === "table") {
        blocks.push(extractTable(el, citations));
        continue;
      }

      if (tag === "ul" || tag === "ol") {
        const items: InlineNode[][] = [];
        for (const li of Array.from(el.children)) {
          if (li.tagName.toLowerCase() === "li") {
            const inlines = parseInlines(li, citations);
            if (inlines.length) items.push(inlines);
          }
        }
        if (items.length) {
          blocks.push({ type: "list", ordered: tag === "ol", items });
        }
        continue;
      }

      if (tag === "blockquote") {
        const innerBlocks = parseElementToBlocks(el, citations);
        if (innerBlocks.length) blocks.push({ type: "blockquote", blocks: innerBlocks });
        continue;
      }

      if (tag === "hr") {
        blocks.push({ type: "hr" });
        continue;
      }

      if (tag === "p") {
        // Check if paragraph contains ONLY a single display math element
        const katexDisplay = el.querySelector(":scope > .katex-display, :scope > .math-display");
        if (katexDisplay && el.children.length === 1 && (el.textContent || "").trim() === (katexDisplay.textContent || "").trim()) {
          const dm = extractLatexFromElement(katexDisplay);
          if (dm) {
            blocks.push({ type: "mathBlock", tex: dm.tex });
            continue;
          }
        }
        const rawText = (el.textContent || "").trim();
        const displayTex = parseDisplayMathText(rawText);
        if (displayTex && !el.querySelector(".katex, mjx-container, code, a")) {
          blocks.push({ type: "mathBlock", tex: displayTex });
          continue;
        }
        const inlines = parseInlines(el, citations);
        if (inlines.length) blocks.push({ type: "paragraph", inlines });
        continue;
      }

      // Generic container (div, section, article, span)
      // If it directly wraps a table or pre or katex-display or block elements, recurse
      const hasBlockChildren = el.querySelector("p, pre, table, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, .katex-display, .math-display");
      if (hasBlockChildren) {
        walk(el);
      } else {
        const rawText = (el.textContent || "").trim();
        const displayTex = parseDisplayMathText(rawText);
        if (displayTex) {
          blocks.push({ type: "mathBlock", tex: displayTex });
        } else {
          const inlines = parseInlines(el, citations);
          if (inlines.length) blocks.push({ type: "paragraph", inlines });
        }
      }
    }
  };

  walk(root);
  return blocks;
}

export function computeTurnStats(blocks: BlockNode[], citations: Citation[]): TurnStats {
  let equations = 0;
  let tables = 0;
  let codeBlocks = 0;

  const countInlines = (inlines: InlineNode[]) => {
    for (const node of inlines) {
      if (node.type === "mathInline") equations++;
      else if (node.type === "bold" || node.type === "italic") countInlines(node.children);
    }
  };

  const countBlocks = (list: BlockNode[]) => {
    for (const b of list) {
      switch (b.type) {
        case "mathBlock":
          equations++;
          break;
        case "table":
          tables++;
          for (const h of b.headers) countInlines(h);
          for (const r of b.rows) for (const c of r) countInlines(c);
          break;
        case "code":
          codeBlocks++;
          break;
        case "heading":
        case "paragraph":
          countInlines(b.inlines);
          break;
        case "list":
          for (const item of b.items) countInlines(item);
          break;
        case "blockquote":
          countBlocks(b.blocks);
          break;
      }
    }
  };

  countBlocks(blocks);
  return { equations, tables, codeBlocks, citations: citations.length };
}

export function buildPreviewText(blocks: BlockNode[], maxLen = 110): string {
  const parts: string[] = [];
  const flattenInlines = (inlines: InlineNode[]): string =>
    inlines
      .map((n) => {
        if (n.type === "text" || n.type === "code") return n.text;
        if (n.type === "mathInline") return `$${n.tex}$`;
        if (n.type === "link") return n.text;
        if (n.type === "citation") return `[${n.index}]`;
        return flattenInlines(n.children);
      })
      .join("");

  for (const b of blocks) {
    if (b.type === "heading" || b.type === "paragraph") {
      parts.push(flattenInlines(b.inlines));
    } else if (b.type === "mathBlock") {
      parts.push(`$$${b.tex}$$`);
    } else if (b.type === "code") {
      parts.push(`[${b.language} code]`);
    } else if (b.type === "table") {
      parts.push(`[Table: ${b.rows.length} rows]`);
    }
    if (parts.join(" ").length >= maxLen) break;
  }

  const joined = parts.join(" ").replace(/\s+/g, " ").trim();
  if (joined.length <= maxLen) return joined;
  return joined.slice(0, maxLen - 1).trimEnd() + "…";
}
