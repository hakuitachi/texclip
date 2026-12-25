import { extractConversationFromDocument } from "../extractors/platforms.js";
import { exportToMarkdown } from "../converters/markdownExporter.js";

/**
 * TeXClip Content Script
 * 100% browser-local DOM extraction for ChatGPT, Claude, and Perplexity.
 */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "TEXCLIP_PING") {
    sendResponse({ ok: true, url: window.location.href });
    return true;
  }

  if (message?.type === "TEXCLIP_EXTRACT") {
    try {
      const conversation = extractConversationFromDocument(document, window.location.href);
      sendResponse({ ok: true, conversation });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      sendResponse({ ok: false, error: msg });
    }
    return true;
  }

  if (message?.type === "TEXCLIP_QUICK_COPY_LATEST") {
    try {
      const conversation = extractConversationFromDocument(document, window.location.href);
      const assistantTurns = conversation.turns.filter((t) => t.role === "assistant");
      const latest = assistantTurns[assistantTurns.length - 1] ?? conversation.turns[conversation.turns.length - 1];
      if (!latest) {
        sendResponse({ ok: false, error: "No assistant message found on this page." });
        return true;
      }
      const md = exportToMarkdown(conversation, {
        format: "md",
        selectedTurnIds: [latest.id],
        includeMetadata: false,
        includeCitations: true,
      });
      navigator.clipboard.writeText(md).then(
        () => sendResponse({ ok: true, length: md.length }),
        (e) => sendResponse({ ok: false, error: String(e) })
      );
    } catch (err: unknown) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  return false;
});
