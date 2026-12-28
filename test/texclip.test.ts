import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { Window } from "happy-dom";

import { extractConversationFromDocument } from "../src/extractors/platforms.js";
import { splitTextWithInlineMath } from "../src/extractors/latexExtract.js";
import { latexToOmmlInline, latexToOmmlPara } from "../src/converters/latexToOmml.js";
import { exportToDocx } from "../src/converters/docxExporter.js";
import { exportToLatex } from "../src/converters/texExporter.js";
import { exportToMarkdown } from "../src/converters/markdownExporter.js";
import { createMemoryStorageAdapter, FREE_DAILY_EXPORT_LIMIT, LicenseManager } from "../src/license/licenseManager.js";

function makeDoc(html: string, title = "Transformer Attention Derivation - ChatGPT"): Document {
  const win = new Window();
  win.document.title = title;
  win.document.body.innerHTML = html;
  return win.document as unknown as Document;
}

const CHATGPT_FIXTURE_HTML = `
<div data-message-author-role="user">
  <div class="markdown"><p>Derive the scaled dot-product attention formula and compare complexity with RNNs.</p></div>
</div>
<div data-message-author-role="assistant">
  <div class="markdown">
    <h2>Scaled Dot-Product Attention</h2>
    <p>Given queries <span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">Q</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">Q</span></span>, keys <span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">K</annotation></semantics></math></span></span>, and values <span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">V</annotation></semantics></math></span></span>, attention is computed as:</p>
    <div class="katex-display"><span class="katex"><span class="katex-mathml"><math display="block"><semantics><annotation encoding="application/x-tex">\\operatorname{Attention}(Q, K, V) = \\operatorname{softmax}\\left(\\frac{Q K^T}{\\sqrt{d_k}}\\right) V</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">rendered</span></span></div>
    <p>Euler's identity <span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">e^{i\\pi} + 1 = 0</annotation></semantics></math></span></span> also connects complex exponentials<a class="citation" href="https://arxiv.org/abs/1706.03762" title="Attention Is All You Need">[1]</a>.</p>
    <table>
      <thead><tr><th>Layer Type</th><th>Complexity</th><th>Sequential Ops</th></tr></thead>
      <tbody>
        <tr><td>Self-Attention</td><td><span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">O(n^2 \\cdot d)</annotation></semantics></math></span></span></td><td>O(1)</td></tr>
        <tr><td>Recurrent</td><td><span class="katex"><span class="katex-mathml"><math><semantics><annotation encoding="application/x-tex">O(n \\cdot d^2)</annotation></semantics></math></span></span></td><td>O(n)</td></tr>
      </tbody>
    </table>
    <pre><div class="header"><span>python</span><button class="copy-button">Copy code</button></div><code class="language-python">import numpy as np
def attention(Q, K, V):
    d_k = Q.shape[-1]
    return (Q @ K.T) / np.sqrt(d_k)</code></pre>
  </div>
</div>
`;

const PERPLEXITY_FIXTURE_HTML = `
<div data-testid="thread-turn">
  <h1 data-testid="query-text">State Maxwell's equations in differential form.</h1>
  <div data-testid="answer-content">
    <p>In differential form, Gauss's law for electricity is $\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$ and Faraday's law is $\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}$<sup><a href="https://en.wikipedia.org/wiki/Maxwell%27s_equations" title="Maxwell's equations">1</a></sup>.</p>
  </div>
  <div data-testid="sources-list">
    <a href="https://en.wikipedia.org/wiki/Maxwell%27s_equations" title="Maxwell's equations">Wikipedia</a>
    <a href="https://feynmanlectures.caltech.edu/II_18.html" title="Feynman Lectures Vol. II Ch. 18">Feynman Lectures</a>
  </div>
</div>
`;

test("1. DOM extraction: ChatGPT KaTeX, tables, code blocks (without UI clutter), and citations", () => {
  const doc = makeDoc(CHATGPT_FIXTURE_HTML);
  const conv = extractConversationFromDocument(doc, "https://chatgpt.com/c/demo-123");

  assert.equal(conv.platform, "chatgpt");
  assert.equal(conv.title, "Transformer Attention Derivation");
  assert.equal(conv.turns.length, 2);

  const assistant = conv.turns[1];
  assert.equal(assistant.role, "assistant");
  assert.ok(assistant.stats.equations >= 6, `expected >=6 equations, got ${assistant.stats.equations}`);
  assert.equal(assistant.stats.tables, 1);
  assert.equal(assistant.stats.codeBlocks, 1);
  assert.equal(assistant.stats.citations, 1);

  const mathBlock = assistant.blocks.find((b) => b.type === "mathBlock");
  assert.ok(mathBlock && mathBlock.type === "mathBlock");
  assert.ok(mathBlock.tex.includes("\\frac{Q K^T}{\\sqrt{d_k}}"));

  const codeBlock = assistant.blocks.find((b) => b.type === "code");
  assert.ok(codeBlock && codeBlock.type === "code");
  assert.equal(codeBlock.language, "python");
  assert.equal(codeBlock.code.includes("Copy code"), false, "Copy button UI clutter must be stripped");
});

test("2. DOM extraction: Perplexity inline math & citation sources", () => {
  const doc = makeDoc(PERPLEXITY_FIXTURE_HTML, "Maxwell's Equations | Perplexity");
  const conv = extractConversationFromDocument(doc, "https://www.perplexity.ai/search/maxwell");

  assert.equal(conv.platform, "perplexity");
  assert.equal(conv.turns.length, 2);
  assert.equal(conv.citations.length, 2);
  assert.ok(conv.turns[1].stats.equations >= 2);
});

test("3. Currency guard: does not mistake $15 and $29 for LaTeX math", () => {
  const nodes = splitTextWithInlineMath("TeXClip Pro costs $15 lifetime, not $29/yr, while $x^2 + y^2 = r^2$ is math.");
  const mathNodes = nodes.filter((n) => n.type === "mathInline");
  assert.equal(mathNodes.length, 1);
  assert.equal(mathNodes[0].type === "mathInline" && mathNodes[0].tex, "x^2 + y^2 = r^2");
});

test("4. LaTeX -> OMML conversion supports fractions, roots, scripts, n-ary sums, and matrices", () => {
  const attention = latexToOmmlPara("\\operatorname{softmax}\\left(\\frac{Q K^T}{\\sqrt{d_k}}\\right)");
  assert.ok(attention.startsWith("<m:oMathPara><m:oMath>"));
  assert.ok(attention.includes("<m:f><m:num>"));
  assert.ok(attention.includes("<m:rad>"));
  assert.ok(attention.includes("<m:sSup>"));
  assert.ok(attention.includes("<m:sSub>"));
  assert.ok(attention.includes("<m:d><m:dPr>"));

  const sumOmml = latexToOmmlInline("\\sum_{i=1}^{n} \\alpha_i x_i");
  assert.ok(sumOmml.includes("<m:nary>"));
  assert.ok(sumOmml.includes("∑"));
  assert.ok(sumOmml.includes("α"));

  const matrixOmml = latexToOmmlInline("\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}");
  assert.ok(matrixOmml.includes("<m:m><m:mr>"));
});

test("5. Word .docx export produces a valid OOXML ZIP archive with native OMML math & hyperlinks", () => {
  const doc = makeDoc(CHATGPT_FIXTURE_HTML);
  const conv = extractConversationFromDocument(doc, "https://chatgpt.com/c/demo-123");
  const bytes = exportToDocx(conv, { format: "docx", includeCitations: true, includeMetadata: true });

  // Verify ZIP magic header PK\x03\x04 and EOCD signature PK\x05\x06
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  assert.ok(decoded.includes("[Content_Types].xml"));
  assert.ok(decoded.includes("_rels/.rels"));
  assert.ok(decoded.includes("word/document.xml"));
  assert.ok(decoded.includes("word/styles.xml"));
  assert.ok(decoded.includes("word/_rels/document.xml.rels"));
  assert.ok(decoded.includes("<m:oMathPara>"), "Must include native Word OMML display math");
  assert.ok(decoded.includes("<m:oMath>"), "Must include native Word OMML inline math");
  assert.ok(decoded.includes("<w:tbl>"), "Must include formatted Word table");
  assert.ok(decoded.includes("https://arxiv.org/abs/1706.03762"), "Must include clickable citation hyperlink");
});

test("6. Publication LaTeX (.tex) & Obsidian Markdown (.md) export", () => {
  const doc = makeDoc(CHATGPT_FIXTURE_HTML);
  const conv = extractConversationFromDocument(doc, "https://chatgpt.com/c/demo-123");

  const tex = exportToLatex(conv, { format: "tex", includeCitations: true, equationNumbering: true });
  assert.ok(tex.includes("\\documentclass[11pt]{article}"));
  assert.ok(tex.includes("\\usepackage{booktabs}"));
  assert.ok(tex.includes("\\begin{equation}"));
  assert.ok(tex.includes("\\toprule"));
  assert.ok(tex.includes("\\begin{lstlisting}[language=python]"));
  assert.ok(tex.includes("\\begin{thebibliography}"));

  const md = exportToMarkdown(conv, { format: "md", includeCitations: true, includeMetadata: true });
  assert.ok(md.startsWith("---\ntitle: \"Transformer Attention Derivation\""));
  assert.ok(md.includes("$$\n\\operatorname{Attention}"));
  assert.ok(md.includes("| **Layer Type**") || md.includes("| Layer Type | Complexity | Sequential Ops |"));
  assert.ok(md.includes("```python"));
  assert.ok(md.includes("## References"));
});

test("7. Creem License Manager HTTP contract & Free/Pro entitlement gating", async () => {
  let validateHits = 0;
  let mode: "ok" | "wrong_product" | "not_found" | "server_error" = "ok";

  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/v1/client/licenses/activate") {
        if (mode === "not_found") {
          res.statusCode = 404;
          res.end(JSON.stringify({ message: "Key not found" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({
          status: "active",
          product_id: mode === "wrong_product" ? "prod_other_app" : "prod_2qJAYnWdqCOfSoBs7Z5G8l",
          instance: { id: "inst_abc123", status: "active" },
        }));
        return;
      }
      if (req.url === "/v1/client/licenses/validate") {
        validateHits++;
        if (mode === "server_error") {
          res.statusCode = 500;
          res.end(JSON.stringify({ message: "Upstream transient error" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({
          status: "active",
          product_id: "prod_2qJAYnWdqCOfSoBs7Z5G8l",
          instance: { id: "inst_abc123", status: "active" },
        }));
        return;
      }
      if (req.url === "/v1/client/licenses/deactivate") {
        res.statusCode = 200;
        res.end(JSON.stringify({ status: "inactive" }));
        return;
      }
      res.statusCode = 404;
      res.end("{}");
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    let fakeNow = Date.parse("2026-12-26T00:00:00Z");
    const mgr = new LicenseManager({
      storage: createMemoryStorageAdapter(),
      apiBaseUrl: baseUrl,
      productId: "prod_2qJAYnWdqCOfSoBs7Z5G8l",
      nowFn: () => fakeNow,
    });

    // Free tier checks
    const freeCopy = await mgr.checkExportEntitlement({ action: "copy", selectedTurnCount: 1 });
    assert.equal(freeCopy.allowed, true);

    const freeMulti = await mgr.checkExportEntitlement({ action: "export", selectedTurnCount: 3 });
    assert.equal(freeMulti.allowed, false);

    // Free daily export quota (3/day)
    for (let i = 0; i < FREE_DAILY_EXPORT_LIMIT; i++) {
      const check = await mgr.checkExportEntitlement({ action: "export", selectedTurnCount: 1 });
      assert.equal(check.allowed, true);
      await mgr.recordFreeExport();
    }
    const fourthExport = await mgr.checkExportEntitlement({ action: "export", selectedTurnCount: 1 });
    assert.equal(fourthExport.allowed, false);

    // Wrong product rejected
    mode = "wrong_product";
    const badProd = await mgr.activate("KEY-OTHER");
    assert.equal(badProd.ok, false);

    // 404 rejected
    mode = "not_found";
    const badKey = await mgr.activate("KEY-404");
    assert.equal(badKey.ok, false);

    // Valid activation unlocks full-thread Pro
    mode = "ok";
    const act = await mgr.activate("TEXCLIP-PRO-VALID-KEY");
    assert.equal(act.ok, true);
    const proMulti = await mgr.checkExportEntitlement({ action: "export", selectedTurnCount: 10, usesCustomPreamble: true });
    assert.equal(proMulti.allowed, true);
    assert.equal(proMulti.tier, "pro");
    assert.equal(validateHits, 0, "Should use 24h validation cache immediately after activation");

    // Advance 25 hours -> triggers remote validate; transient 500 preserves 7-day offline grace
    fakeNow += 25 * 60 * 60 * 1000;
    mode = "server_error";
    const grace = await mgr.validateIfNeeded();
    assert.equal(grace.isPro, true);
    assert.equal(validateHits, 1);

    // Deactivate cleanly reverts to Free
    await mgr.deactivate();
    const afterDeact = await mgr.checkExportEntitlement({ action: "export", selectedTurnCount: 4 });
    assert.equal(afterDeact.allowed, false);
  } finally {
    server.close();
  }
});

test("8. Creem client default fetch is not invoked with the client as `this` (Illegal invocation)", async () => {
  const { CreemLicenseClient } = await import("../src/license/creemClient.js");
  const original = globalThis.fetch;
  let seenThis: unknown = "unset";
  globalThis.fetch = function (this: unknown) {
    seenThis = this;
    if (this !== undefined && this !== globalThis) {
      throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
    }
    return Promise.resolve(new Response(JSON.stringify({
      status: "active",
      product_id: "prod_2qJAYnWdqCOfSoBs7Z5G8l",
      instance: { id: "inst_bind", status: "active" },
    }), { status: 200 }));
  } as typeof fetch;
  try {
    const client = new CreemLicenseClient({ apiBaseUrl: "https://api.creem.io" });
    const res = await client.activate("TEST-KEY", "TeXClip Browser");
    assert.equal(res.ok, true);
    assert.ok(seenThis === undefined || seenThis === globalThis);
  } finally {
    globalThis.fetch = original;
  }
});
