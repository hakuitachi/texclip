import type { Conversation, ExportFormat } from "../types/conversation.js";
import { exportToDocx } from "../converters/docxExporter.js";
import { exportToLatex } from "../converters/texExporter.js";
import { exportToMarkdown } from "../converters/markdownExporter.js";
import {
  createChromeStorageAdapter,
  FREE_DAILY_EXPORT_LIMIT,
  LicenseManager,
  TEXCLIP_CREEM_CONFIG,
} from "../license/licenseManager.js";

const licenseManager = new LicenseManager({
  storage: createChromeStorageAdapter(),
});

let currentConversation: Conversation | null = null;
let selectedTurnIds = new Set<string>();
let currentFormat: ExportFormat = "docx";
let isPro = false;

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function showBanner(text: string, kind: "info" | "success" | "error") {
  const el = $<HTMLDivElement>("status-banner");
  el.textContent = text;
  el.className = `banner ${kind}`;
}

function hideBanner() {
  $<HTMLDivElement>("status-banner").className = "banner hidden";
}

function sanitizeFilename(title: string, ext: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "texclip-export"}.${ext}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function refreshLicenseUi() {
  const [{ isPro: proActive }, quota] = await Promise.all([
    licenseManager.validateIfNeeded(false),
    licenseManager.getDailyQuota(),
  ]);
  isPro = proActive;

  const badge = $<HTMLSpanElement>("tier-badge");
  badge.textContent = isPro ? "PRO" : "FREE";
  badge.className = isPro ? "badge badge-pro" : "badge badge-free";

  $<HTMLDivElement>("license-active-view").classList.toggle("hidden", !isPro);
  $<HTMLDivElement>("license-form-view").classList.toggle("hidden", isPro);
  $<HTMLAnchorElement>("checkout-link").href = TEXCLIP_CREEM_CONFIG.checkoutUrl;

  const remaining = Math.max(0, FREE_DAILY_EXPORT_LIMIT - quota.exportsUsed);
  $<HTMLSpanElement>("quota-text").textContent = isPro
    ? "TeXClip Pro active · Unlimited full-thread Word, LaTeX & Obsidian exports"
    : `Free: unlimited 1-turn copy · ${remaining}/${FREE_DAILY_EXPORT_LIMIT} file exports left today`;
}

function updateStatsAndSelectionUi() {
  if (!currentConversation) return;
  const turns = currentConversation.turns;
  const chosen = turns.filter((t) => selectedTurnIds.has(t.id));

  let eq = 0, tbl = 0, code = 0, cite = 0;
  for (const t of chosen) {
    eq += t.stats.equations;
    tbl += t.stats.tables;
    code += t.stats.codeBlocks;
    cite += t.stats.citations;
  }

  $<HTMLSpanElement>("stat-eq").textContent = String(eq);
  $<HTMLSpanElement>("stat-tbl").textContent = String(tbl);
  $<HTMLSpanElement>("stat-code").textContent = String(code);
  $<HTMLSpanElement>("stat-cite").textContent = String(cite);
  $<HTMLSpanElement>("selected-count").textContent = String(chosen.length);
  $<HTMLSpanElement>("total-count").textContent = String(turns.length);
}

function renderTurnsList() {
  const container = $<HTMLDivElement>("turns-list");
  container.innerHTML = "";
  if (!currentConversation || currentConversation.turns.length === 0) {
    container.innerHTML = '<div class="empty-state">Open a ChatGPT, Claude, or Perplexity conversation to extract equations, tables &amp; citations.</div>';
    return;
  }

  for (const turn of currentConversation.turns) {
    const label = document.createElement("label");
    label.className = `turn-item ${selectedTurnIds.has(turn.id) ? "selected" : ""}`;

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = selectedTurnIds.has(turn.id);
    cb.addEventListener("change", () => {
      if (cb.checked) selectedTurnIds.add(turn.id);
      else selectedTurnIds.delete(turn.id);
      label.classList.toggle("selected", cb.checked);
      updateStatsAndSelectionUi();
    });

    const body = document.createElement("div");
    body.className = "turn-body";

    const meta = document.createElement("div");
    meta.className = "turn-meta";

    const roleTag = document.createElement("span");
    roleTag.className = `role-tag ${turn.role}`;
    roleTag.textContent = turn.role === "assistant" ? `Assistant #${turn.index}` : `Prompt #${turn.index}`;

    const miniStats = document.createElement("span");
    miniStats.className = "turn-mini-stats";
    const badges: string[] = [];
    if (turn.stats.equations) badges.push(`${turn.stats.equations} eq`);
    if (turn.stats.tables) badges.push(`${turn.stats.tables} tbl`);
    if (turn.stats.codeBlocks) badges.push(`${turn.stats.codeBlocks} code`);
    if (turn.stats.citations) badges.push(`${turn.stats.citations} cite`);
    miniStats.textContent = badges.join(" · ");

    meta.append(roleTag, miniStats);

    const preview = document.createElement("div");
    preview.className = "turn-preview";
    preview.textContent = turn.preview;

    body.append(meta, preview);
    label.append(cb, body);
    container.appendChild(label);
  }
  updateStatsAndSelectionUi();
}

async function scanActiveTab() {
  const pill = $<HTMLSpanElement>("platform-pill");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      pill.textContent = "No active tab";
      return;
    }

    const res = await chrome.tabs.sendMessage(tab.id, { type: "TEXCLIP_EXTRACT" });
    if (!res?.ok || !res.conversation) {
      pill.textContent = "Unsupported tab";
      showBanner("Navigate to chatgpt.com, claude.ai, or perplexity.ai and reload if you just installed TeXClip.", "info");
      renderTurnsList();
      return;
    }

    currentConversation = res.conversation as Conversation;
    const platformName: Record<string, string> = {
      chatgpt: "ChatGPT",
      claude: "Claude",
      perplexity: "Perplexity",
      unknown: "Web Page",
    };
    pill.textContent = platformName[currentConversation.platform] || "Detected";
    pill.classList.add("active");

    // Default selection: latest assistant turn (instant Free-friendly experience)
    const assistantTurns = currentConversation.turns.filter((t) => t.role === "assistant");
    const latest = assistantTurns[assistantTurns.length - 1] ?? currentConversation.turns[currentConversation.turns.length - 1];
    selectedTurnIds = new Set(latest ? [latest.id] : []);
    renderTurnsList();
  } catch {
    pill.textContent = "Open AI Chat";
    showBanner("Open a ChatGPT, Claude, or Perplexity conversation tab to use TeXClip.", "info");
    renderTurnsList();
  }
}

function getExportOptions() {
  return {
    format: currentFormat,
    selectedTurnIds: Array.from(selectedTurnIds),
    includeCitations: $<HTMLInputElement>("opt-citations").checked,
    includeMetadata: $<HTMLInputElement>("opt-metadata").checked,
    equationNumbering: $<HTMLInputElement>("opt-numbered").checked,
  };
}

async function handleCopy() {
  hideBanner();
  if (!currentConversation || selectedTurnIds.size === 0) {
    showBanner("Select at least one message to copy.", "error");
    return;
  }

  const entitlement = await licenseManager.checkExportEntitlement({
    action: "copy",
    selectedTurnCount: selectedTurnIds.size,
  });
  if (!entitlement.allowed) {
    showBanner(entitlement.reason || "Pro required.", "error");
    $<HTMLElement>("license-drawer").classList.remove("hidden");
    return;
  }

  const opts = getExportOptions();
  const text = currentFormat === "tex"
    ? exportToLatex(currentConversation, opts)
    : exportToMarkdown(currentConversation, opts);

  await navigator.clipboard.writeText(text);
  showBanner(`Copied clean ${currentFormat === "tex" ? "LaTeX" : "Markdown"} to clipboard (${text.length.toLocaleString()} chars).`, "success");
}

async function handleExport() {
  hideBanner();
  if (!currentConversation || selectedTurnIds.size === 0) {
    showBanner("Select at least one message to export.", "error");
    return;
  }

  const entitlement = await licenseManager.checkExportEntitlement({
    action: "export",
    selectedTurnCount: selectedTurnIds.size,
  });
  if (!entitlement.allowed) {
    showBanner(entitlement.reason || "Pro required.", "error");
    $<HTMLElement>("license-drawer").classList.remove("hidden");
    return;
  }

  const opts = getExportOptions();
  if (currentFormat === "docx") {
    const bytes = exportToDocx(currentConversation, opts);
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    triggerDownload(blob, sanitizeFilename(currentConversation.title, "docx"));
  } else if (currentFormat === "tex") {
    const tex = exportToLatex(currentConversation, opts);
    triggerDownload(new Blob([tex], { type: "application/x-tex;charset=utf-8" }), sanitizeFilename(currentConversation.title, "tex"));
  } else {
    const md = exportToMarkdown(currentConversation, opts);
    triggerDownload(new Blob([md], { type: "text/markdown;charset=utf-8" }), sanitizeFilename(currentConversation.title, "md"));
  }

  if (entitlement.tier === "free") {
    await licenseManager.recordFreeExport();
    await refreshLicenseUi();
  }
  showBanner(`Exported .${currentFormat} cleanly on your device (0 bytes sent to any server).`, "success");
}

function bindEvents() {
  // Format tabs
  document.querySelectorAll<HTMLButtonElement>(".fmt-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".fmt-tab").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      currentFormat = (btn.dataset.format as ExportFormat) || "docx";
      $<HTMLSpanElement>("btn-export-label").textContent = `Export .${currentFormat}`;
    });
  });

  // Selection shortcuts
  $<HTMLButtonElement>("btn-select-latest").addEventListener("click", () => {
    if (!currentConversation) return;
    const assistants = currentConversation.turns.filter((t) => t.role === "assistant");
    const last = assistants[assistants.length - 1] ?? currentConversation.turns[currentConversation.turns.length - 1];
    selectedTurnIds = new Set(last ? [last.id] : []);
    renderTurnsList();
  });

  $<HTMLButtonElement>("btn-select-assistant").addEventListener("click", () => {
    if (!currentConversation) return;
    selectedTurnIds = new Set(currentConversation.turns.filter((t) => t.role === "assistant").map((t) => t.id));
    renderTurnsList();
  });

  $<HTMLButtonElement>("btn-select-all").addEventListener("click", () => {
    if (!currentConversation) return;
    selectedTurnIds = new Set(currentConversation.turns.map((t) => t.id));
    renderTurnsList();
  });

  // Actions
  $<HTMLButtonElement>("btn-copy").addEventListener("click", () => { void handleCopy(); });
  $<HTMLButtonElement>("btn-export").addEventListener("click", () => { void handleExport(); });

  // License drawer
  $<HTMLButtonElement>("btn-license-toggle").addEventListener("click", () => {
    $<HTMLElement>("license-drawer").classList.toggle("hidden");
  });

  $<HTMLButtonElement>("btn-activate").addEventListener("click", async () => {
    const input = $<HTMLInputElement>("license-key-input");
    const msg = $<HTMLSpanElement>("license-msg");
    msg.textContent = "Verifying with Creem…";
    const res = await licenseManager.activate(input.value);
    msg.textContent = res.message;
    if (res.ok) {
      input.value = "";
      await refreshLicenseUi();
      showBanner(res.message, "success");
    }
  });

  $<HTMLButtonElement>("btn-deactivate").addEventListener("click", async () => {
    const res = await licenseManager.deactivate();
    await refreshLicenseUi();
    showBanner(res.message, "info");
  });
}

bindEvents();
void refreshLicenseUi();
void scanActiveTab();
