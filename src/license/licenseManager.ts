import { CreemLicenseClient, evaluateCreemPayload } from "./creemClient.js";

export const TEXCLIP_CREEM_CONFIG = {
  apiBaseUrl: "https://api.creem.io",
  productId: "prod_2qJAYnWdqCOfSoBs7Z5G8l",
  checkoutUrl: "https://www.creem.io/payment/prod_2qJAYnWdqCOfSoBs7Z5G8l",
  priceLabel: "$15 one-time lifetime",
} as const;

export const FREE_DAILY_EXPORT_LIMIT = 3;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;      // 24 hours
const GRACE_TTL_MS = 7 * 24 * 60 * 60 * 1000;  // 7 days offline grace on transient failures

export interface StoredLicenseState {
  tier: "free" | "pro";
  licenseKey?: string;
  instanceId?: string;
  lastValidatedAt?: number;
  productId?: string;
}

export interface DailyQuotaState {
  date: string; // YYYY-MM-DD
  exportsUsed: number;
}

export interface StorageAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export function createChromeStorageAdapter(): StorageAdapter {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const res = await chrome.storage.local.get(key);
      return res[key] as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      await chrome.storage.local.set({ [key]: value });
    },
    async remove(key: string): Promise<void> {
      await chrome.storage.local.remove(key);
    },
  };
}

export function createMemoryStorageAdapter(): StorageAdapter {
  const map = new Map<string, unknown>();
  return {
    async get<T>(key: string): Promise<T | undefined> {
      return map.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      map.set(key, value);
    },
    async remove(key: string): Promise<void> {
      map.delete(key);
    },
  };
}

export interface EntitlementResult {
  allowed: boolean;
  tier: "free" | "pro";
  reason?: string;
  remainingFreeToday?: number;
}

export interface LicenseManagerOptions {
  storage: StorageAdapter;
  apiBaseUrl?: string;
  productId?: string;
  fetchFn?: typeof fetch;
  nowFn?: () => number;
}

const LICENSE_KEY_STORAGE = "texclip_license_v1";
const QUOTA_KEY_STORAGE = "texclip_quota_v1";

export class LicenseManager {
  private readonly storage: StorageAdapter;
  private readonly client: CreemLicenseClient;
  private readonly productId: string;
  private readonly nowFn: () => number;

  constructor(opts: LicenseManagerOptions) {
    this.storage = opts.storage;
    this.productId = opts.productId ?? TEXCLIP_CREEM_CONFIG.productId;
    this.nowFn = opts.nowFn ?? (() => Date.now());
    this.client = new CreemLicenseClient({
      apiBaseUrl: opts.apiBaseUrl ?? TEXCLIP_CREEM_CONFIG.apiBaseUrl,
      fetchFn: opts.fetchFn,
    });
  }

  private todayStr(): string {
    return new Date(this.nowFn()).toISOString().slice(0, 10);
  }

  async getState(): Promise<StoredLicenseState> {
    return (await this.storage.get<StoredLicenseState>(LICENSE_KEY_STORAGE)) ?? { tier: "free" };
  }

  async getDailyQuota(): Promise<DailyQuotaState> {
    const today = this.todayStr();
    const stored = await this.storage.get<DailyQuotaState>(QUOTA_KEY_STORAGE);
    if (!stored || stored.date !== today) {
      return { date: today, exportsUsed: 0 };
    }
    return stored;
  }

  async activate(key: string, instanceName = "TeXClip Browser"): Promise<{ ok: boolean; message: string; state: StoredLicenseState }> {
    const trimmed = key.trim();
    if (!trimmed) {
      return { ok: false, message: "Please enter a valid Creem license key.", state: await this.getState() };
    }

    const res = await this.client.activate(trimmed, instanceName);
    if (!res.ok) {
      return { ok: false, message: res.error, state: await this.getState() };
    }

    const evalRes = evaluateCreemPayload(res.data, this.productId);
    if (!evalRes.valid) {
      return { ok: false, message: evalRes.reason || "License key is not valid for TeXClip Pro.", state: await this.getState() };
    }

    const state: StoredLicenseState = {
      tier: "pro",
      licenseKey: trimmed,
      instanceId: res.data.instance!.id,
      lastValidatedAt: this.nowFn(),
      productId: res.data.product_id,
    };
    await this.storage.set(LICENSE_KEY_STORAGE, state);
    return { ok: true, message: "TeXClip Pro activated! Full-thread Word & LaTeX exports unlocked.", state };
  }

  async validateIfNeeded(force = false): Promise<{ isPro: boolean; state: StoredLicenseState; notice?: string }> {
    const state = await this.getState();
    if (state.tier !== "pro" || !state.licenseKey || !state.instanceId) {
      return { isPro: false, state: { tier: "free" } };
    }

    const age = this.nowFn() - (state.lastValidatedAt ?? 0);
    if (!force && age < CACHE_TTL_MS) {
      return { isPro: true, state };
    }

    const res = await this.client.validate(state.licenseKey, state.instanceId);
    if (res.ok) {
      const evalRes = evaluateCreemPayload(res.data, this.productId);
      if (evalRes.valid) {
        const updated: StoredLicenseState = { ...state, lastValidatedAt: this.nowFn() };
        await this.storage.set(LICENSE_KEY_STORAGE, updated);
        return { isPro: true, state: updated };
      }
      // Hard invalidation (revoked / wrong product)
      const downgraded: StoredLicenseState = { tier: "free" };
      await this.storage.set(LICENSE_KEY_STORAGE, downgraded);
      return { isPro: false, state: downgraded, notice: evalRes.reason };
    }

    if (res.kind === "transient" && age < GRACE_TTL_MS) {
      return { isPro: true, state, notice: "Offline grace period active." };
    }

    const downgraded: StoredLicenseState = { tier: "free" };
    await this.storage.set(LICENSE_KEY_STORAGE, downgraded);
    return { isPro: false, state: downgraded, notice: res.error };
  }

  async deactivate(): Promise<{ ok: boolean; message: string }> {
    const state = await this.getState();
    if (state.licenseKey && state.instanceId) {
      await this.client.deactivate(state.licenseKey, state.instanceId);
    }
    await this.storage.remove(LICENSE_KEY_STORAGE);
    return { ok: true, message: "License deactivated on this browser." };
  }

  /**
   * Free tier:
   * - Single-message copy (Markdown/LaTeX): unlimited
   * - Single-message file export (.docx / .tex / .md): up to 3/day
   * - Full-thread / multi-turn export (>1 turn) or custom LaTeX preamble: Pro ($15 lifetime)
   */
  async checkExportEntitlement(params: {
    action: "copy" | "export";
    selectedTurnCount: number;
    usesCustomPreamble?: boolean;
  }): Promise<EntitlementResult> {
    const { isPro } = await this.validateIfNeeded(false);
    if (isPro) {
      return { allowed: true, tier: "pro" };
    }

    if (params.selectedTurnCount > 1) {
      return {
        allowed: false,
        tier: "free",
        reason: "Full-thread & multi-turn exports require TeXClip Pro ($15 one-time lifetime). Select 1 turn for Free copy/export, or activate Pro.",
      };
    }

    if (params.usesCustomPreamble) {
      return {
        allowed: false,
        tier: "free",
        reason: "Custom LaTeX preamble templates require TeXClip Pro ($15 one-time lifetime).",
      };
    }

    if (params.action === "copy") {
      return { allowed: true, tier: "free" };
    }

    const quota = await this.getDailyQuota();
    const remaining = Math.max(0, FREE_DAILY_EXPORT_LIMIT - quota.exportsUsed);
    if (remaining <= 0) {
      return {
        allowed: false,
        tier: "free",
        remainingFreeToday: 0,
        reason: `You've used all ${FREE_DAILY_EXPORT_LIMIT} free file exports today. Single-message copy remains unlimited, or unlock unlimited Word/LaTeX exports with TeXClip Pro ($15 lifetime).`,
      };
    }

    return { allowed: true, tier: "free", remainingFreeToday: remaining };
  }

  async recordFreeExport(): Promise<DailyQuotaState> {
    const quota = await this.getDailyQuota();
    const updated: DailyQuotaState = { date: quota.date, exportsUsed: quota.exportsUsed + 1 };
    await this.storage.set(QUOTA_KEY_STORAGE, updated);
    return updated;
  }
}
