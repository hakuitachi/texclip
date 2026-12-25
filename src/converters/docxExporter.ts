import type { BlockNode, Citation, Conversation, ExportOptions, InlineNode, Turn } from "../types/conversation.js";
import { escapeXml, latexToOmmlInline, latexToOmmlPara } from "./latexToOmml.js";
import { buildZip } from "./zipBuilder.js";

interface HyperlinkRegistry {
  relMap: Map<string, string>;
  register(url: string): string;
}

function createHyperlinkRegistry(): HyperlinkRegistry {
  const relMap = new Map<string, string>();
  let nextId = 10;
  return {
    relMap,
    register(url: string): string {
      const existing = relMap.get(url);
      if (existing) return existing;
      const rId = `rId${nextId++}`;
      relMap.set(url, rId);
      return rId;
    },
  };
}

function renderInlineRuns(
  inlines: InlineNode[],
  links: HyperlinkRegistry,
  style: { bold?: boolean; italic?: boolean } = {}
): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case "text": {
          const parts = node.text.split("\n");
          const rPr = [
            style.bold ? "<w:b/>" : "",
            style.italic ? "<w:i/>" : "",
          ].filter(Boolean).join("");
          const rPrXml = rPr ? `<w:rPr>${rPr}</w:rPr>` : "";
          return parts
            .map((p, idx) => {
              const br = idx > 0 ? "<w:br/>" : "";
              return `<w:r>${rPrXml}${br}<w:t xml:space="preserve">${escapeXml(p)}</w:t></w:r>`;
            })
            .join("");
        }
        case "bold":
          return renderInlineRuns(node.children, links, { ...style, bold: true });
        case "italic":
          return renderInlineRuns(node.children, links, { ...style, italic: true });
        case "code":
          return `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${escapeXml(node.text)}</w:t></w:r>`;
        case "mathInline":
          return latexToOmmlInline(node.tex);
        case "link": {
          const rId = links.register(node.url);
          return `<w:hyperlink r:id="${rId}"><w:r><w:rPr><w:color w:val="2563EB"/><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">${escapeXml(node.text)}</w:t></w:r></w:hyperlink>`;
        }
        case "citation": {
          const rId = links.register(node.url);
          return `<w:hyperlink r:id="${rId}"><w:r><w:rPr><w:color w:val="2563EB"/><w:vertAlign w:val="superscript"/><w:sz w:val="16"/></w:rPr><w:t>[${node.index}]</w:t></w:r></w:hyperlink>`;
        }
      }
    })
    .join("");
}

function renderBlockXml(block: BlockNode, links: HyperlinkRegistry): string {
  switch (block.type) {
    case "heading": {
      const styleId = `Heading${Math.min(block.level, 3)}`;
      return `<w:p><w:pPr><w:pStyle w:val="${styleId}"/></w:pPr>${renderInlineRuns(block.inlines, links)}</w:p>`;
    }
    case "paragraph":
      return `<w:p><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr>${renderInlineRuns(block.inlines, links)}</w:p>`;
    case "mathBlock":
      return `<w:p><w:pPr><w:spacing w:before="140" w:after="140"/><w:jc w:val="center"/></w:pPr>${latexToOmmlPara(block.tex)}</w:p>`;
    case "code": {
      const langLabel = block.language ? block.language.toUpperCase() : "CODE";
      const lines = block.code.split("\n");
      const runs = lines
        .map((line, i) => {
          const br = i > 0 ? "<w:br/>" : "";
          return `<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/><w:color w:val="0F172A"/></w:rPr>${br}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`;
        })
        .join("");
      return (
        `<w:p><w:pPr><w:spacing w:before="120" w:after="0"/><w:shd w:val="clear" w:color="auto" w:fill="E2E8F0"/><w:ind w:left="140" w:right="140"/></w:pPr>` +
        `<w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI"/><w:b/><w:sz w:val="16"/><w:color w:val="475569"/></w:rPr><w:t>${escapeXml(langLabel)}</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:spacing w:before="0" w:after="140" w:line="240" w:lineRule="auto"/><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="6" w:color="6366F1"/></w:pBdr><w:ind w:left="140" w:right="140"/></w:pPr>${runs}</w:p>`
      );
    }
    case "table": {
      const allRows: { cells: InlineNode[][]; isHeader: boolean }[] = [];
      if (block.headers.length) allRows.push({ cells: block.headers, isHeader: true });
      for (const r of block.rows) allRows.push({ cells: r, isHeader: false });
      const colCount = Math.max(1, ...allRows.map((r) => r.cells.length));
      const colWidth = Math.floor(9000 / colCount);
      const gridCols = Array.from({ length: colCount }, () => `<w:gridCol w:w="${colWidth}"/>`).join("");

      const rowsXml = allRows
        .map((row) => {
          const cellsXml = Array.from({ length: colCount }, (_, i) => {
            const cellInlines = row.cells[i] || [];
            const shd = row.isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF2FF"/>' : "";
            return `<w:tc><w:tcPr><w:tcW w:w="${colWidth}" w:type="dxa"/>${shd}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:after="40"/></w:pPr>${renderInlineRuns(cellInlines, links, { bold: row.isHeader })}</w:p></w:tc>`;
          }).join("");
          const trPr = row.isHeader ? "<w:trPr><w:tblHeader/></w:trPr>" : "";
          return `<w:tr>${trPr}${cellsXml}</w:tr>`;
        })
        .join("");

      return (
        `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>` +
        `<w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
        `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>` +
        `<w:left w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
        `<w:right w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
        `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
        `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>` +
        `</w:tblBorders></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml}</w:tbl>` +
        `<w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>`
      );
    }
    case "list":
      return block.items
        .map((item, idx) => {
          const prefix = block.ordered ? `${idx + 1}. ` : "• ";
          return `<w:p><w:pPr><w:ind w:left="360" w:hanging="180"/><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">${escapeXml(prefix)}</w:t></w:r>${renderInlineRuns(item, links)}</w:p>`;
        })
        .join("");
    case "blockquote":
      return block.blocks
        .map((inner) => {
          if (inner.type === "paragraph") {
            return `<w:p><w:pPr><w:ind w:left="360"/><w:pBdr><w:left w:val="single" w:sz="16" w:space="10" w:color="94A3B8"/></w:pBdr><w:spacing w:after="100"/></w:pPr>${renderInlineRuns(inner.inlines, links, { italic: true })}</w:p>`;
          }
          return renderBlockXml(inner, links);
        })
        .join("");
    case "hr":
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>';
  }
}

export function selectTurns(conversation: Conversation, options: ExportOptions): Turn[] {
  let turns = conversation.turns;
  if (options.selectedTurnIds && options.selectedTurnIds.length > 0) {
    const allowed = new Set(options.selectedTurnIds);
    turns = turns.filter((t) => allowed.has(t.id));
  }
  if (options.includeUserTurns === false) {
    turns = turns.filter((t) => t.role === "assistant");
  }
  return turns;
}

export function exportToDocx(conversation: Conversation, options: ExportOptions): Uint8Array {
  const turns = selectTurns(conversation, options);
  const links = createHyperlinkRegistry();
  const bodyParts: string[] = [];

  // Title & Metadata header
  if (options.includeMetadata !== false) {
    bodyParts.push(
      `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>${escapeXml(conversation.title)}</w:t></w:r></w:p>`
    );
    const metaText = `Source: ${conversation.platform.toUpperCase()}  |  Exported via TeXClip  |  ${conversation.extractedAt.slice(0, 10)}`;
    bodyParts.push(
      `<w:p><w:pPr><w:spacing w:after="200"/></w:pPr><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>${escapeXml(metaText)}</w:t></w:r></w:p>`
    );
  }

  const collectedCitations: Citation[] = [];
  const seenUrls = new Set<string>();

  for (const turn of turns) {
    const roleLabel = turn.role === "user" ? "Prompt" : "Assistant";
    const badgeColor = turn.role === "user" ? "475569" : "4F46E5";
    if (turns.length > 1) {
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:before="200" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="E2E8F0"/></w:pBdr></w:pPr><w:r><w:rPr><w:b/><w:color w:val="${badgeColor}"/><w:sz w:val="20"/></w:rPr><w:t>${escapeXml(roleLabel)} #${turn.index}</w:t></w:r></w:p>`
      );
    }
    for (const block of turn.blocks) {
      bodyParts.push(renderBlockXml(block, links));
    }
    for (const c of turn.citations) {
      if (!seenUrls.has(c.url)) {
        seenUrls.add(c.url);
        collectedCitations.push(c);
      }
    }
  }

  if (options.includeCitations !== false && collectedCitations.length > 0) {
    bodyParts.push(
      `<w:p><w:pPr><w:pStyle w:val="Heading2"/><w:spacing w:before="240" w:after="100"/></w:pPr><w:r><w:t>References</w:t></w:r></w:p>`
    );
    for (const c of collectedCitations) {
      const rId = links.register(c.url);
      bodyParts.push(
        `<w:p><w:pPr><w:ind w:left="360" w:hanging="240"/><w:spacing w:after="60"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">[${c.index}] </w:t></w:r><w:r><w:t xml:space="preserve">${escapeXml(c.title)} — </w:t></w:r><w:hyperlink r:id="${rId}"><w:r><w:rPr><w:color w:val="2563EB"/><w:u w:val="single"/></w:rPr><w:t>${escapeXml(c.url)}</w:t></w:r></w:hyperlink></w:p>`
      );
    }
  }

  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">' +
    `<w:body>${bodyParts.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="0F172A"/></w:rPr></w:rPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="0F172A"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="240" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="1E293B"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:spacing w:before="200" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1E293B"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:spacing w:before="160" w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="334155"/></w:rPr></w:style>' +
    "</w:styles>";

  const hyperlinkRels = Array.from(links.relMap.entries())
    .map(
      ([url, rId]) =>
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(url)}" TargetMode="External"/>`
    )
    .join("");

  const documentRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    hyperlinkRels +
    "</Relationships>";

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    "</Relationships>";

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    "</Types>";

  return buildZip([
    { path: "[Content_Types].xml", content: contentTypesXml },
    { path: "_rels/.rels", content: rootRelsXml },
    { path: "word/document.xml", content: documentXml },
    { path: "word/styles.xml", content: stylesXml },
    { path: "word/_rels/document.xml.rels", content: documentRelsXml },
  ]);
}
