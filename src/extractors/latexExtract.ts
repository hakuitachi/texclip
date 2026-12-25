import type { InlineNode } from "../types/conversation.js";

/**
 * Extracts raw LaTeX source from a KaTeX or MathJax DOM element.
 * Returns null if the element is not a recognized math container.
 */
export function extractLatexFromElement(el: Element): { tex: string; display: boolean } | null {
  const tag = el.tagName.toLowerCase();

  // 1. KaTeX display wrapper
  if (el.classList.contains("katex-display")) {
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann?.textContent) {
      return { tex: cleanTex(ann.textContent), display: true };
    }
  }

  // 2. KaTeX inline or display inner container
  if (el.classList.contains("katex") || el.classList.contains("math-inline") || el.classList.contains("math-display")) {
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann?.textContent) {
      const display =
        el.classList.contains("katex-display") ||
        el.classList.contains("math-display") ||
        Boolean(el.closest(".katex-display"));
      return { tex: cleanTex(ann.textContent), display };
    }
    const dataTex = el.getAttribute("data-tex") || el.getAttribute("data-latex");
    if (dataTex) {
      const display = el.classList.contains("math-display") || el.getAttribute("data-display") === "true";
      return { tex: cleanTex(dataTex), display };
    }
  }

  // 3. Standard MathML <math> element with <annotation encoding="application/x-tex">
  if (tag === "math") {
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann?.textContent) {
      const display = el.getAttribute("display") === "block" || Boolean(el.closest(".katex-display"));
      return { tex: cleanTex(ann.textContent), display };
    }
  }

  // 4. MathJax v3 (<mjx-container>)
  if (tag === "mjx-container" || el.classList.contains("MathJax")) {
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann?.textContent) {
      const display = el.getAttribute("display") === "true" || el.classList.contains("MJX-TEX-DISPLAY");
      return { tex: cleanTex(ann.textContent), display };
    }
    const dataTex = el.getAttribute("data-tex") || el.getAttribute("data-latex");
    if (dataTex) {
      return { tex: cleanTex(dataTex), display: el.getAttribute("display") === "true" };
    }
    const script = el.nextElementSibling;
    if (script && script.tagName.toLowerCase() === "script" && script.getAttribute("type")?.startsWith("math/tex")) {
      const display = script.getAttribute("type")?.includes("mode=display") ?? false;
      return { tex: cleanTex(script.textContent || ""), display };
    }
  }

  // 5. MathJax v2 raw <script type="math/tex">
  if (tag === "script" && el.getAttribute("type")?.startsWith("math/tex")) {
    const display = el.getAttribute("type")?.includes("mode=display") ?? false;
    return { tex: cleanTex(el.textContent || ""), display };
  }

  return null;
}

export function cleanTex(raw: string): string {
  return raw
    .replace(/^\s*\$\$|\$\$\s*$/g, "")
    .replace(/^\s*\\\[|\\\]\s*$/g, "")
    .replace(/^\s*\\\(|\\\)\s*$/g, "")
    .replace(/^\s*\$|\$\s*$/g, "")
    .trim();
}

/**
 * Splits a plain text string that may contain inline LaTeX delimiters
 * ($...$ or \(...\)) into InlineNode[]. Avoids mistaking currency like "$15"
 * for math by requiring non-whitespace after opening $ and before closing $,
 * and excluding simple digit-only currency amounts.
 */
export function splitTextWithInlineMath(text: string): InlineNode[] {
  if (!text) return [];
  const nodes: InlineNode[] = [];
  // Match \( ... \) or $ ... $ (not preceded by \ and not $$)
  const regex = /\\\((.+?)\\\)|(?<!\\|\$)\$(?!\s|\$)([^$\n]+?)(?<!\s)\$(?!\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const fullStart = match.index;
    const texCandidate = (match[1] ?? match[2] ?? "").trim();

    // Guard against currency pairs like "$15 and $29"
    if (!match[1] && /^\d[\d,.]*(\s+(and|to|or|-)\s+\$?\d+)?$/i.test(texCandidate)) {
      continue;
    }

    if (fullStart > lastIndex) {
      nodes.push({ type: "text", text: text.slice(lastIndex, fullStart) });
    }
    nodes.push({ type: "mathInline", tex: texCandidate });
    lastIndex = fullStart + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: "text", text: text.slice(lastIndex) });
  }
  return nodes;
}
