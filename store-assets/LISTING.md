# TeXClip — Store Listing Package (Chrome Web Store, Firefox AMO, Edge Add-ons)

## Extension Name
**TeXClip — AI Chat to Word & LaTeX Exporter**

## Short Description (≤ 132 chars)
100% local AI chat exporter for ChatGPT, Claude & Perplexity. Lossless editable Word (.docx OMML) equations, LaTeX (.tex) & Obsidian (.md).

## Category
Productivity / Developer Tools

## Full Description
Stop wrestling with broken LaTeX equations, collapsed Markdown tables, and stripped citations when copying AI research threads into Microsoft Word, Overleaf, or Obsidian.

**TeXClip** runs **100% locally in your browser** (zero backend, zero tracking, zero conversation data ever leaves your device) to extract raw KaTeX/MathJax TeX annotations, structured tables, language-tagged code blocks, and numbered citation links directly from **ChatGPT**, **Claude**, and **Perplexity**.

### Key Features
- **Native Editable Word Equations (.docx OMML):** Converts raw LaTeX directly into Microsoft Word's native Office Math Markup Language (`<m:oMath>` / `<m:oMathPara>`). Fractions, roots, subscripts/superscripts, sums, integrals, Greek letters, and matrices open as 100% click-to-edit native Word equations—no blurry screenshots or broken Unicode.
- **Publication-Ready LaTeX (.tex):** Generates clean, Overleaf-ready `.tex` documents using `amsmath`, `amssymb`, `booktabs` (`\toprule` / `\midrule` / `\bottomrule`), `listings` code blocks, and `\begin{thebibliography}` citations.
- **Obsidian & Notion Markdown (.md):** Exports clean Markdown with YAML frontmatter (`title`, `source`, `url`, `exported`, `tags`), normalized `$...$` and `$$...$$` math delimiters, GFM tables, and preserved reference links.
- **Selective Message Picker:** Export the entire conversation or cherry-pick only the assistant derivations you need—with live equation, table, code, and citation counters.
- **Zero UI Clutter:** Automatically strips "Copy code" buttons, hidden accessibility nodes, and chat chrome before exporting.

### Simple, Transparent Pricing
- **Free Forever:** Unlimited single-message clean Markdown & LaTeX copy + up to 3 single-message `.docx` / `.tex` file exports per day. No account required.
- **TeXClip Pro ($15 one-time lifetime via Creem License Key):** Unlocks unlimited full-thread & multi-turn exports to Word (`.docx` OMML), publication LaTeX (`.tex`), and Obsidian (`.md`), plus custom preamble templates. Pay once, own forever.

---

## Privacy Policy
**TeXClip does not collect, store, transmit, or sell any user data or conversation content.**
- All DOM extraction, LaTeX-to-OMML conversion, OOXML `.docx` packaging, `.tex` formatting, and `.md` generation happen **100% locally inside your browser**.
- Zero analytics, zero telemetry, zero ads, and zero third-party trackers.
- The **only** optional network request TeXClip ever makes is when you voluntarily activate or validate a Pro license key against Creem's public client license API (`https://api.creem.io/v1/client/licenses/*`), sending only your license key and a generic browser instance label.

---

## Permission Justifications (for Chrome Web Store / Firefox AMO Reviewers)
- **`activeTab`**: Allows TeXClip to read the DOM of the currently active ChatGPT, Claude, or Perplexity tab solely when the user clicks the extension icon to extract and export the conversation locally.
- **`storage`**: Stores the user's local export preferences, daily free-export counter, and optional Creem Pro license state locally in `chrome.storage.local`.
- **Host permissions (`chatgpt.com`, `chat.openai.com`, `claude.ai`, `perplexity.ai`)**: Injects the lightweight read-only content script required to extract raw KaTeX/MathJax TeX annotations, tables, code blocks, and citation links from supported AI chat pages.
- **Host permission (`https://api.creem.io/*`)**: Enables direct client-side verification of optional Creem Pro license keys without any intermediate backend server.

---

## Promo Assets Checklist
- `icons/icon-512.png` — 512×512 PNG store icon (plus 16/32/48/128 PNGs bundled inside the extension)
- `store-assets/01-hero.png` — 1280×800 Hero overview (ChatGPT + TeXClip popup)
- `store-assets/02-latex-to-word.png` — 1280×800 Before vs. After editable Word OMML equations
- `store-assets/03-selective-export.png` — 1280×800 Selective turn picker + LaTeX & Obsidian output
- `store-assets/04-free-vs-pro.png` — 1280×800 Free vs. Pro ($15 one-time lifetime) comparison
