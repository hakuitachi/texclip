# TeXClip — AI Chat to Word & LaTeX Exporter

[![Free Web Cleaner](https://img.shields.io/badge/Try%20Online-Free%20AI%20LaTeX%20Cleaner-0f766e?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/ai-latex-word-cleaner)
[![Booktabs Generator](https://img.shields.io/badge/Try%20Online-CSV%20to%20LaTeX%20Booktabs-1d4ed8?style=flat-square)](https://citeflow-web-hub.vercel.app/tools/csv-to-latex-booktabs)

![TeXClip Live AI LaTeX to Word & Clean .tex Demo](assets/demo.gif)

**100% browser-local Manifest V3 extension** for **Chrome, Firefox, and Edge** that exports **ChatGPT**, **Claude**, **DeepSeek**, and **Perplexity** conversations into **editable Microsoft Word (`.docx` OMML) equations**, **publication-ready LaTeX (`.tex`)**, and **Obsidian Markdown (`.md`)**—with zero backend and zero data leaving your device.

> **Try it instantly in your browser (no install, no login):** [AI Chat LaTeX → Word & Clean `.tex` Cleaner](https://citeflow-web-hub.vercel.app/tools/ai-latex-word-cleaner) · [CSV/Markdown → LaTeX Booktabs Generator](https://citeflow-web-hub.vercel.app/tools/csv-to-latex-booktabs) · [All CiteFlow Tools](https://citeflow-web-hub.vercel.app)

## Why TeXClip?

Standard copy-paste from AI chat interfaces breaks mathematical notation, collapses tables, strips citations, and pastes "Copy code" UI buttons into your manuscript. **TeXClip** reads raw KaTeX/MathJax TeX annotations directly from the DOM and runs a pure TypeScript conversion engine locally in your browser:

- **Word (`.docx`) with Native OMML Equations:** Converts LaTeX (`\frac`, `\sqrt`, `\sum`, `\int`, `\begin{pmatrix}`, Greek symbols, scripts, accents) directly into native Word `<m:oMath>` / `<m:oMathPara>` objects. Every equation is click-to-edit in Word 2016–365, WPS, and LibreOffice.
- **Publication LaTeX (`.tex`):** Generates Overleaf-ready documents with `amsmath`, `amssymb`, `booktabs` tables, `listings` code blocks, and `thebibliography` citations.
- **Obsidian / Notion Markdown (`.md`):** Outputs clean YAML frontmatter, normalized `$...$` / `$$...$$` math, GFM tables, and numbered citation links.
- **Selective Message Picker:** Cherry-pick exact assistant turns or export full threads with live equation, table, code, and citation counters.

![Before vs After Word OMML](store-assets/02-latex-to-word.png)

## Free vs. Pro ($15 One-Time Lifetime)

| Feature | TeXClip Free ($0) | TeXClip Pro ($15 lifetime) |
| :--- | :---: | :---: |
| Single-message clean Markdown & LaTeX copy | Unlimited | Unlimited |
| KaTeX & MathJax raw TeX extraction | Included | Included |
| Single-message `.docx` / `.tex` file export | Up to 3 / day | Unlimited |
| **Full-thread & multi-turn `.docx` (OMML) / `.tex` / `.md` export** | — | **Unlimited** |
| Custom LaTeX preamble & batch Obsidian export | — | **Included** |
| Offline 7-day grace + zero subscription | — | **Included** |

Pro licenses are verified directly against Creem's public client API (`https://api.creem.io/v1/client/licenses/*`) with zero API key bundled in the extension.

Buy TeXClip Pro: [Lifetime $15](https://www.creem.io/payment/prod_2qJAYnWdqCOfSoBs7Z5G8l)

## Install from GitHub Releases

Download the pre-built MV3 package from the [Releases](https://github.com/hakuitachi/texclip/releases) page:
- **Chrome / Edge / Brave:** Download `texclip-v1.0.1-chrome.zip`, unzip, open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
- **Firefox:** Download `texclip-v1.0.1-firefox.zip`, open `about:debugging#/runtime/this-firefox`, and click **Load Temporary Add-on** (or install from Firefox Add-ons once published).

## Build & Test Locally

```bash
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

Build outputs:
- `dist-chrome/` + `releases/texclip-v1.0.1-chrome.zip`
- `dist-firefox/` + `releases/texclip-v1.0.1-firefox.zip`

## Privacy

TeXClip processes 100% of your conversations locally in the browser. Zero chat content, telemetry, or analytics are ever transmitted to any server.
