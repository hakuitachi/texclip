import type { Conversation, Platform, Turn } from "../types/conversation.js";
import { buildPreviewText, computeTurnStats, createCitationCollector, parseElementToBlocks } from "./domParser.js";

export function detectPlatform(url: string): Platform {
  const lower = url.toLowerCase();
  if (lower.includes("chatgpt.com") || lower.includes("chat.openai.com")) return "chatgpt";
  if (lower.includes("claude.ai")) return "claude";
  if (lower.includes("perplexity.ai")) return "perplexity";
  return "unknown";
}

interface RawTurnElement {
  role: "user" | "assistant";
  root: Element;
  extraSources?: Element | null;
}

function collectChatGPTTurns(doc: Document): RawTurnElement[] {
  const nodes = Array.from(doc.querySelectorAll("[data-message-author-role]"));
  if (nodes.length > 0) {
    return nodes.map((el) => {
      const roleAttr = el.getAttribute("data-message-author-role");
      const role: "user" | "assistant" = roleAttr === "user" ? "user" : "assistant";
      const content = el.querySelector(".markdown, .prose, [data-message-content]") || el;
      return { role, root: content };
    });
  }
  const articles = Array.from(doc.querySelectorAll("article"));
  return articles.map((el, idx) => ({
    role: idx % 2 === 0 ? "user" : "assistant",
    root: el.querySelector(".markdown, .prose") || el,
  }));
}

function collectClaudeTurns(doc: Document): RawTurnElement[] {
  const turns: RawTurnElement[] = [];
  const candidates = Array.from(
    doc.querySelectorAll(
      '[data-testid="user-message"], [data-testid="assistant-message"], .font-user-message, .font-claude-message, .font-claude-response'
    )
  );
  for (const el of candidates) {
    const testId = el.getAttribute("data-testid") || "";
    const cls = el.getAttribute("class") || "";
    const isUser = testId === "user-message" || cls.includes("font-user-message");
    turns.push({ role: isUser ? "user" : "assistant", root: el });
  }
  return turns;
}

function collectPerplexityTurns(doc: Document): RawTurnElement[] {
  const turns: RawTurnElement[] = [];
  const blocks = Array.from(doc.querySelectorAll('[data-testid="thread-turn"], .perplexity-turn'));
  if (blocks.length > 0) {
    for (const block of blocks) {
      const query = block.querySelector('[data-testid="query-text"], h1, .query-text');
      if (query) turns.push({ role: "user", root: query });
      const answer = block.querySelector('[data-testid="answer-content"], .prose, .markdown-content');
      const sources = block.querySelector('[data-testid="sources-list"], .sources-list');
      if (answer) turns.push({ role: "assistant", root: answer, extraSources: sources });
    }
    return turns;
  }

  // Fallback for live Perplexity DOM structure
  const queries = Array.from(doc.querySelectorAll('h1, [data-testid="query-text"]'));
  const answers = Array.from(doc.querySelectorAll('[data-testid="answer-content"], .prose'));
  const count = Math.max(queries.length, answers.length);
  for (let i = 0; i < count; i++) {
    if (queries[i]) turns.push({ role: "user", root: queries[i] });
    if (answers[i]) turns.push({ role: "assistant", root: answers[i] });
  }
  return turns;
}

function collectGenericTurns(doc: Document): RawTurnElement[] {
  const proseNodes = Array.from(doc.querySelectorAll("article, .markdown, .prose, main"));
  if (proseNodes.length === 0) return [];
  return proseNodes.map((el) => ({ role: "assistant", root: el }));
}

function extractTitle(doc: Document, platform: Platform): string {
  const raw = (doc.title || "").trim();
  const cleaned = raw
    .replace(/\s*[-|–—]\s*(ChatGPT|Claude|Perplexity).*$/i, "")
    .replace(/^(ChatGPT|Claude|Perplexity)\s*[-|–—:]\s*/i, "")
    .trim();
  if (cleaned) return cleaned;
  if (platform === "chatgpt") return "ChatGPT Research Thread";
  if (platform === "claude") return "Claude Research Thread";
  if (platform === "perplexity") return "Perplexity Research Thread";
  return "AI Research Thread";
}

export function extractConversationFromDocument(doc: Document, url: string): Conversation {
  const platform = detectPlatform(url);
  let rawTurns: RawTurnElement[] = [];

  if (platform === "chatgpt") rawTurns = collectChatGPTTurns(doc);
  else if (platform === "claude") rawTurns = collectClaudeTurns(doc);
  else if (platform === "perplexity") rawTurns = collectPerplexityTurns(doc);

  if (rawTurns.length === 0) {
    rawTurns = collectGenericTurns(doc);
  }

  const globalCitations = createCitationCollector();
  const turns: Turn[] = [];

  rawTurns.forEach((raw, idx) => {
    const turnCitations = createCitationCollector();
    const blocks = parseElementToBlocks(raw.root, turnCitations);

    if (raw.extraSources) {
      const links = Array.from(raw.extraSources.querySelectorAll("a[href^='http']"));
      for (const a of links) {
        const href = a.getAttribute("href") || "";
        const title = (a.getAttribute("title") || a.textContent || "").trim();
        if (href) turnCitations.add(href, title);
      }
    }

    if (blocks.length === 0) return;

    // Register into global citations
    for (const c of turnCitations.list) {
      globalCitations.add(c.url, c.title);
    }

    turns.push({
      id: `turn-${idx + 1}`,
      index: turns.length + 1,
      role: raw.role,
      preview: buildPreviewText(blocks),
      blocks,
      citations: turnCitations.list,
      stats: computeTurnStats(blocks, turnCitations.list),
    });
  });

  return {
    title: extractTitle(doc, platform),
    platform,
    url,
    extractedAt: new Date().toISOString(),
    turns,
    citations: globalCitations.list,
  };
}
