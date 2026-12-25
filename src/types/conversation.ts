export type Platform = "chatgpt" | "claude" | "perplexity" | "unknown";

export interface Citation {
  index: number;
  title: string;
  url: string;
  domain?: string;
}

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "mathInline"; tex: string }
  | { type: "link"; text: string; url: string }
  | { type: "citation"; index: number; url: string; title?: string };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; inlines: InlineNode[] }
  | { type: "paragraph"; inlines: InlineNode[] }
  | { type: "mathBlock"; tex: string }
  | { type: "code"; language: string; code: string }
  | { type: "table"; headers: InlineNode[][]; rows: InlineNode[][][] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] }
  | { type: "blockquote"; blocks: BlockNode[] }
  | { type: "hr" };

export interface TurnStats {
  equations: number;
  tables: number;
  codeBlocks: number;
  citations: number;
}

export interface Turn {
  id: string;
  index: number;
  role: "user" | "assistant";
  preview: string;
  blocks: BlockNode[];
  citations: Citation[];
  stats: TurnStats;
}

export interface Conversation {
  title: string;
  platform: Platform;
  url: string;
  extractedAt: string;
  turns: Turn[];
  citations: Citation[];
}

export type ExportFormat = "docx" | "tex" | "md";

export interface ExportOptions {
  format: ExportFormat;
  selectedTurnIds?: string[];
  includeUserTurns?: boolean;
  includeMetadata?: boolean;
  includeCitations?: boolean;
  customLatexPreamble?: string;
  obsidianTags?: string[];
  equationNumbering?: boolean;
}
