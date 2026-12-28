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
- **Chrome / Edge / Brave:** Download `texclip-v1.0.2-chrome.zip`, unzip, open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
- **Firefox:** Download `texclip-v1.0.2-firefox.zip`, open `about:debugging#/runtime/this-firefox`, and click **Load Temporary Add-on** (or install from Firefox Add-ons once published).

## Activate TeXClip Pro

These steps match the published **v1.0.2** popup.

1. Buy TeXClip Pro with the [Lifetime $15](https://www.creem.io/payment/prod_2qJAYnWdqCOfSoBs7Z5G8l) link above.
2. Copy the Creem license key. [Creem's license-key documentation](https://docs.creem.io/features/addons/licenses) says the key is included in the email receipt and can be copied later from the [Creem customer portal](https://docs.creem.io/features/customer-portal). The order confirmation page shows the key only when checkout does not redirect to a success URL, so use the receipt or the portal if you do not see it there.
3. Open the TeXClip popup and click the key icon in the header. Its tooltip is **Pro License & Settings**. This opens the **TeXClip Pro License** panel.
4. Paste the key into the field with the placeholder `Paste Creem license key…`, then click **Activate**.
5. While it checks the key, the panel shows `Verifying with Creem…`. On success, it shows `TeXClip Pro activated! Full-thread Word & LaTeX exports unlocked.` and then `✓ Pro license active on this browser`. To remove the license from this browser later, click **Deactivate**.

### If activation fails

- **Older versions.** Before v1.0.2, activation could fail before any request reached Creem with `Failed to execute 'fetch' on 'Window': Illegal invocation`. Update to v1.0.2 first (see below), then activate again.
- **`Please enter a valid Creem license key.`** The field was empty. Paste the key and click **Activate** again.
- **`License key or instance not found (404).`** Creem did not find that key. Copy the whole key again, without extra spaces or missing characters.
- **`License key belongs to a different product …`** The key was issued for another product. Use the key from the TeXClip Pro purchase.
- **`License rejected (400: expired, disabled, or activation limit reached).`** Creem refused the key for one of those reasons.
- A connection problem shows the network error in the same message area. Check the connection and try again.

## Update an older manual install

TeXClip is installed by loading an unpacked folder, so it does not update itself. Versions before v1.0.2 cannot activate a Pro license.

### Chrome and Edge

1. Find the folder you originally loaded with **Load unpacked**. Its path is shown on the TeXClip card at `chrome://extensions` or `edge://extensions`.
2. Download [texclip-v1.0.2-chrome.zip](https://github.com/hakuitachi/texclip/releases/download/v1.0.2/texclip-v1.0.2-chrome.zip) and unzip it.
3. Replace the contents of that original folder with the contents of the new unzipped folder. Keep using the same folder, and do not click **Remove**.
4. On the extensions page, click the reload icon on the TeXClip card.
5. Check that the TeXClip card shows version `1.0.2`.

Keeping the same folder and reloading keeps the extension ID, so data in `chrome.storage.local` stays: the daily free-export count and a stored Pro license if one was saved. Removing the extension, or loading the new files from a different folder, uses a different extension ID, and the earlier local data is not available there. If that happens, open the license panel and paste the license key again.

### Firefox

The Firefox package is loaded as a temporary add-on from `about:debugging#/runtime/this-firefox`, and Firefox removes temporary add-ons when it restarts.

1. Download [texclip-v1.0.2-firefox.zip](https://github.com/hakuitachi/texclip/releases/download/v1.0.2/texclip-v1.0.2-firefox.zip) and unzip it.
2. If the current temporary add-on was loaded from an unzipped folder, replace the files in that same folder with the new version, then click **Reload** on the TeXClip card. Do not click **Remove** first.
3. If Firefox was restarted, or the add-on was loaded from the zip file itself, click **Load Temporary Add-on** and select `manifest.json` inside the new unzipped folder.
4. Check that the TeXClip card on `about:debugging` shows version `1.0.2`.

Mozilla documents that local storage for a temporary installation can persist even if the extension is removed and the browser is restarted. After the update, open the license panel and check whether it says `✓ Pro license active on this browser`. If it does not, paste the license key and click **Activate**.

## Build & Test Locally

```bash
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
```

Build outputs:
- `dist-chrome/` + `releases/texclip-v1.0.2-chrome.zip`
- `dist-firefox/` + `releases/texclip-v1.0.2-firefox.zip`

## Privacy

TeXClip processes 100% of your conversations locally in the browser. Zero chat content, telemetry, or analytics are ever transmitted to any server.
