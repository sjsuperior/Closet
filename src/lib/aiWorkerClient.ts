import type {
  ClothingCategory,
  ClothingItem,
  Formality,
  InspirationAnalysis,
  Occasion,
  Season,
  StyleProfile,
  StylistRecommendedOutfit,
} from '../types/wardrobe';
import { CATEGORIES, COLORS, FORMALITIES, OCCASIONS, SEASONS } from '../types/wardrobe';

export interface AIConnectionConfig {
  workerUrl: string;
  /** Strictly held in React memory only — never written to localStorage, sessionStorage, or IndexedDB. */
  accessToken: string;
}

const WORKER_URL_LS_KEY = 'my_virtual_closet_worker_url_v1';

export function loadSavedWorkerUrl(): string {
  try {
    const raw = window.localStorage.getItem(WORKER_URL_LS_KEY);
    return raw ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function saveWorkerUrl(url: string): void {
  try {
    const cleaned = normalizeWorkerUrl(url);
    if (cleaned) {
      window.localStorage.setItem(WORKER_URL_LS_KEY, cleaned);
    } else {
      window.localStorage.removeItem(WORKER_URL_LS_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function normalizeWorkerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed;
}

export function validateWorkerUrl(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeWorkerUrl(raw);
  if (!normalized) {
    return { valid: false, normalized: '', error: 'Please enter your Cloudflare Worker URL.' };
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized,
        error: 'Worker URL must start with https:// so your access token stays encrypted in transit.',
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, normalized, error: 'Please enter a valid Worker web address.' };
    }
    return { valid: true, normalized: parsed.origin };
  } catch {
    return { valid: false, normalized, error: 'Please enter a valid URL (e.g., https://my-virtual-closet-ai.example.workers.dev).' };
  }
}

export interface CompactWardrobeItem {
  id: string;
  name: string;
  category: string;
  color: string;
  pattern: string;
  material: string;
  style: string;
  seasons: string[];
  occasions: string[];
  formality: string;
}

/**
 * Selects only a compact, relevant subset of wardrobe text metadata (NEVER photos!)
 * so the user's entire closet is not sent automatically on every request.
 */
export function selectRelevantWardrobeSubset(
  items: ClothingItem[],
  query: string,
  attachedIds: string[] = [],
  maxItems = 35
): CompactWardrobeItem[] {
  const lower = query.toLowerCase();
  const attachedSet = new Set(attachedIds);

  const scored = items.map((item) => {
    let score = 0;
    if (attachedSet.has(item.id)) score += 100;
    const nameWords = item.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    for (const w of nameWords) {
      if (lower.includes(w)) score += 10;
    }
    if (lower.includes(item.color.toLowerCase())) score += 6;
    if (lower.includes(item.category.toLowerCase())) score += 5;
    if (lower.includes(item.style.toLowerCase())) score += 4;
    for (const s of item.seasons) {
      if (lower.includes(s.toLowerCase())) score += 4;
    }
    for (const o of item.occasions) {
      if (lower.includes(o.toLowerCase())) score += 4;
    }
    if (item.favorite) score += 2;
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, maxItems).map(({ item }) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    color: item.color,
    pattern: item.pattern,
    material: item.material,
    style: item.style,
    seasons: item.seasons,
    occasions: item.occasions,
    formality: item.formality,
  }));
}

export function getCurrentOrigin(): string {
  if (typeof window === 'undefined' || !window.location?.origin) return '';
  return window.location.origin;
}

function formatNetworkError(workerOrigin: string): string {
  const siteOrigin = getCurrentOrigin();
  const originHint = siteOrigin
    ? ` If you are testing from "${siteOrigin}", make sure that exact address is in your Worker's ALLOWED_ORIGINS list (your live GitHub Pages site origin may be different from AI Studio preview).`
    : '';
  return `Could not reach ${workerOrigin} from this browser tab. This is usually a CORS block (origin not allowed in your Worker), a mistyped Worker URL, or a network/ad-blocker restriction.${originHint}`;
}

export async function testWorkerHealth(workerUrl: string): Promise<{ ok: boolean; message: string }> {
  const check = validateWorkerUrl(workerUrl);
  if (!check.valid) {
    return { ok: false, message: check.error || 'Invalid Worker URL.' };
  }
  try {
    const resp = await fetch(`${check.normalized}/health`, { method: 'GET', mode: 'cors' });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: { code?: string; message?: string };
    };
    if (resp.status === 403 || data?.error?.code === 'ORIGIN_NOT_ALLOWED') {
      const siteOrigin = getCurrentOrigin();
      return {
        ok: false,
        message: `Blocked by Worker CORS settings: "${siteOrigin}" is not in ALLOWED_ORIGINS. Open your live GitHub Pages site or add that exact origin in Cloudflare.`,
      };
    }
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        message: data?.error?.message || `Worker responded with status ${resp.status}.`,
      };
    }
    return { ok: true, message: 'Worker is reachable and ready.' };
  } catch {
    return {
      ok: false,
      message: formatNetworkError(check.normalized),
    };
  }
}

export type RateLimitKind = 'per_minute' | 'daily' | 'unknown';

export class WorkerApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds?: number;
  rateLimitKind?: RateLimitKind;

  constructor(
    message: string,
    options: {
      status: number;
      code?: string;
      retryAfterSeconds?: number;
      rateLimitKind?: RateLimitKind;
    }
  ) {
    super(message);
    this.name = 'WorkerApiError';
    this.status = options.status;
    this.code = options.code;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.rateLimitKind = options.rateLimitKind;
  }
}

function parseRetryAfterHeader(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Math.ceil(Number(trimmed));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : 1;
  }
  return undefined;
}

/**
 * Parses durations from upstream rate-limit messages such as:
 * "Please try again in 14.2s", "try again in 1m22s", "try again in 2h15m".
 */
function parseRetrySecondsFromMessage(message: string): number | undefined {
  const match = message.match(/try again in\s+((?:\d+(?:\.\d+)?h)?(?:\d+(?:\.\d+)?m)?(?:\d+(?:\.\d+)?s)?)/i);
  if (!match || !match[1]) return undefined;
  const token = match[1];
  let total = 0;
  const hours = token.match(/(\d+(?:\.\d+)?)h/i);
  const mins = token.match(/(\d+(?:\.\d+)?)m/i);
  const secs = token.match(/(\d+(?:\.\d+)?)s/i);
  if (hours) total += Number(hours[1]) * 3600;
  if (mins) total += Number(mins[1]) * 60;
  if (secs) total += Number(secs[1]);
  return total > 0 ? Math.ceil(total) : undefined;
}

export function classifyRateLimit(
  message: string,
  code: string | undefined,
  retryAfterSeconds: number | undefined
): { kind: RateLimitKind; waitSeconds?: number } {
  const hay = `${code || ''} ${message || ''}`.toLowerCase();

  // Explicit daily limits (tokens per day / requests per day / TPD / RPD) or very long waits (>10 min)
  if (
    /\b(tpd|rpd)\b|per day|daily|tokens per day|requests per day|quota exceeded for the day|daily limit/.test(hay) ||
    (retryAfterSeconds !== undefined && retryAfterSeconds > 600)
  ) {
    return { kind: 'daily', waitSeconds: retryAfterSeconds };
  }

  // Explicit per-minute limits (tokens per minute / requests per minute / TPM / RPM)
  if (
    /\b(tpm|rpm)\b|per minute|per-minute|tokens per minute|requests per minute|minute limit/.test(hay) ||
    (retryAfterSeconds !== undefined && retryAfterSeconds <= 180)
  ) {
    return { kind: 'per_minute', waitSeconds: retryAfterSeconds };
  }

  // Unknown 429 — treat as short per-minute wait only when no huge Retry-After is present
  return { kind: 'unknown', waitSeconds: retryAfterSeconds };
}

async function callWorker<T>(
  config: AIConnectionConfig,
  payload: Record<string, unknown>
): Promise<T> {
  const check = validateWorkerUrl(config.workerUrl);
  if (!check.valid) {
    throw new WorkerApiError(check.error || 'Invalid Worker URL.', { status: 0, code: 'INVALID_URL' });
  }
  if (!config.accessToken.trim()) {
    throw new WorkerApiError(
      'Please enter your personal access token in AI Connection settings first.',
      { status: 401, code: 'MISSING_TOKEN' }
    );
  }

  let resp: Response;
  try {
    resp = await fetch(check.normalized, {
      method: 'POST',
      mode: 'cors',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.accessToken.trim()}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new WorkerApiError(formatNetworkError(check.normalized), {
      status: 0,
      code: 'NETWORK_OR_CORS',
    });
  }

  let body: { ok?: boolean; data?: T; error?: { code?: string; message?: string; retryAfter?: number } } = {};
  try {
    body = await resp.json();
  } catch {
    // ignore json parse error
  }

  if (!resp.ok || !body.ok) {
    const code = body?.error?.code;
    const rawMsg = body?.error?.message || '';
    const retryAfterSeconds =
      parseRetryAfterHeader(resp.headers.get('Retry-After')) ??
      (typeof body?.error?.retryAfter === 'number' && body.error.retryAfter > 0
        ? Math.ceil(body.error.retryAfter)
        : undefined) ??
      parseRetrySecondsFromMessage(rawMsg);

    if (resp.status === 401 || code === 'UNAUTHORIZED') {
      throw new WorkerApiError(
        'Access token was rejected. Check your token in AI Connection settings.',
        { status: resp.status, code: code || 'UNAUTHORIZED' }
      );
    }
    if (resp.status === 403 || code === 'ORIGIN_NOT_ALLOWED') {
      throw new WorkerApiError(
        'This website origin is not allowed by your Worker CORS settings. Use your GitHub Pages site or update ALLOWED_ORIGINS.',
        { status: resp.status, code: code || 'ORIGIN_NOT_ALLOWED' }
      );
    }
    if (resp.status === 429 || code === 'RATE_LIMITED' || code === 'UPSTREAM_RATE_LIMITED') {
      const classified = classifyRateLimit(rawMsg, code, retryAfterSeconds);
      throw new WorkerApiError(
        rawMsg ||
          (classified.kind === 'daily'
            ? 'Daily AI rate limit reached. Try again tomorrow.'
            : 'Per-minute rate limit reached. Waiting for the limit to reset.'),
        {
          status: 429,
          code: code || 'RATE_LIMITED',
          retryAfterSeconds: classified.waitSeconds,
          rateLimitKind: classified.kind,
        }
      );
    }
    if (resp.status === 413 || code === 'PAYLOAD_TOO_LARGE') {
      throw new WorkerApiError(
        'Photo was too large for the Worker limit. Try re-uploading a smaller image.',
        { status: 413, code: code || 'PAYLOAD_TOO_LARGE' }
      );
    }
    throw new WorkerApiError(
      body?.error?.message || `Worker request failed (${resp.status}). You can continue with offline tools.`,
      { status: resp.status, code }
    );
  }

  if (!body.data) {
    throw new WorkerApiError('Worker returned an empty result.', { status: resp.status, code: 'EMPTY_DATA' });
  }
  return body.data;
}

export interface IdentifyClothingResult {
  name: string;
  category: ClothingCategory;
  color: string;
  secondaryColors?: string[];
  pattern: string;
  material: string;
  style: string;
  seasons: Season[];
  occasions: Occasion[];
  formality: Formality;
  brand: string;
  notes: string;
}

export async function workerIdentifyClothing(
  config: AIConnectionConfig,
  imageDataUrl: string
): Promise<IdentifyClothingResult> {
  const data = await callWorker<Record<string, unknown>>(config, {
    action: 'identify_clothing',
    imageDataUrl,
  });

  const category = CATEGORIES.includes(data.category as ClothingCategory)
    ? (data.category as ClothingCategory)
    : 'Tops';
  const color = typeof data.color === 'string' && COLORS.includes(data.color as (typeof COLORS)[number])
    ? data.color
    : 'Black';
  const formality = FORMALITIES.includes(data.formality as Formality)
    ? (data.formality as Formality)
    : 'Casual';
  const seasons: Season[] = Array.isArray(data.seasons)
    ? data.seasons.filter((s): s is Season => SEASONS.includes(s as Season))
    : ['Spring', 'Fall'];
  const occasions: Occasion[] = Array.isArray(data.occasions)
    ? data.occasions.filter((o): o is Occasion => OCCASIONS.includes(o as Occasion))
    : ['Casual'];

  const cleanOptionalBrand = (raw: unknown): string => {
    if (typeof raw !== 'string') return '';
    const t = raw.trim();
    if (!t || /^(unknown|none|n\/a|na|unbranded|not identifiable|not visible|unidentifiable)$/i.test(t)) {
      return '';
    }
    return t;
  };

  const cleanMaterial = (raw: unknown): string => {
    if (typeof raw !== 'string') return 'Unknown';
    const t = raw.trim();
    if (!t || /^(none|n\/a|na|not identifiable|not visible|unidentifiable)$/i.test(t)) {
      return 'Unknown';
    }
    return t;
  };

  return {
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Wardrobe Piece',
    category,
    color,
    secondaryColors: Array.isArray(data.secondaryColors)
      ? data.secondaryColors
          .map((c) => String(c).trim())
          .filter((c) => c && !/^(none|n\/a|unknown)$/i.test(c))
          .slice(0, 3)
      : [],
    pattern: typeof data.pattern === 'string' && data.pattern.trim() ? data.pattern.trim() : 'Solid',
    material: cleanMaterial(data.material),
    style: typeof data.style === 'string' && data.style.trim() ? data.style.trim() : 'Minimalist',
    seasons: seasons.length > 0 ? seasons : (['Spring', 'Fall'] as Season[]),
    occasions: occasions.length > 0 ? occasions : (['Casual'] as Occasion[]),
    formality,
    brand: cleanOptionalBrand(data.brand),
    notes: typeof data.notes === 'string' ? data.notes.trim() : '',
  };
}

export interface ColorPatternAnalysisResult {
  primaryColor: string;
  secondaryColors: string[];
  undertone: string;
  pattern: string;
  texture: string;
  pairingColors: string[];
  summary: string;
}

export async function workerAnalyzeColorPattern(
  config: AIConnectionConfig,
  imageDataUrl: string
): Promise<ColorPatternAnalysisResult> {
  const data = await callWorker<Record<string, unknown>>(config, {
    action: 'analyze_color_pattern',
    imageDataUrl,
  });

  return {
    primaryColor: typeof data.primaryColor === 'string' ? data.primaryColor : 'Unknown',
    secondaryColors: Array.isArray(data.secondaryColors)
      ? data.secondaryColors.map((c) => String(c)).slice(0, 4)
      : [],
    undertone: typeof data.undertone === 'string' ? data.undertone : 'Neutral',
    pattern: typeof data.pattern === 'string' ? data.pattern : 'Solid',
    texture: typeof data.texture === 'string' ? data.texture : 'Unknown',
    pairingColors: Array.isArray(data.pairingColors)
      ? data.pairingColors.map((c) => String(c)).slice(0, 5)
      : [],
    summary: typeof data.summary === 'string' ? data.summary : '',
  };
}

export async function workerAnalyzeInspiration(
  config: AIConnectionConfig,
  imageDataUrl: string,
  wardrobeSubset: CompactWardrobeItem[] = []
): Promise<InspirationAnalysis> {
  const data = await callWorker<Record<string, unknown>>(config, {
    action: 'analyze_inspiration',
    imageDataUrl,
    wardrobe: wardrobeSubset,
  });

  const allowedIds = new Set(wardrobeSubset.map((w) => w.id));
  return {
    overallVibe: typeof data.overallVibe === 'string' ? data.overallVibe : 'Outfit Inspiration',
    colorPalette: Array.isArray(data.colorPalette)
      ? data.colorPalette.map((c) => String(c)).slice(0, 6)
      : [],
    keyPieces: Array.isArray(data.keyPieces)
      ? data.keyPieces
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .slice(0, 6)
          .map((p) => ({
            slot: typeof p.slot === 'string' ? p.slot : 'Piece',
            description: typeof p.description === 'string' ? p.description : '',
          }))
      : [],
    stylingDetails: Array.isArray(data.stylingDetails)
      ? data.stylingDetails.map((d) => String(d)).slice(0, 5)
      : [],
    suitableOccasions: Array.isArray(data.suitableOccasions)
      ? data.suitableOccasions.map((o) => String(o)).slice(0, 4)
      : [],
    suitableSeasons: Array.isArray(data.suitableSeasons)
      ? data.suitableSeasons.map((s) => String(s)).slice(0, 4)
      : [],
    matchedItemIds: Array.isArray(data.matchedItemIds)
      ? Array.from(new Set(data.matchedItemIds.map(String).filter((id) => allowedIds.has(id))))
      : [],
  };
}

export interface StyleChatResult {
  reply: string;
  tips: string[];
}

export async function workerStyleChat(
  config: AIConnectionConfig,
  params: {
    message: string;
    styleProfile: StyleProfile;
    weather: string;
    wardrobeSubset: CompactWardrobeItem[];
    history: Array<{ role: 'user' | 'assistant'; text: string }>;
  }
): Promise<StyleChatResult> {
  const data = await callWorker<Record<string, unknown>>(config, {
    action: 'style_chat',
    message: params.message,
    styleProfile: params.styleProfile,
    weather: params.weather,
    wardrobe: params.wardrobeSubset,
    history: params.history.slice(-6),
  });

  return {
    reply: typeof data.reply === 'string' ? data.reply : 'Here are a few styling notes.',
    tips: Array.isArray(data.tips) ? data.tips.map((t) => String(t)).slice(0, 5) : [],
  };
}

export interface RecommendOutfitsResult {
  reply: string;
  outfits: StylistRecommendedOutfit[];
}

export async function workerRecommendOutfits(
  config: AIConnectionConfig,
  params: {
    message: string;
    styleProfile: StyleProfile;
    weather: string;
    wardrobeSubset: CompactWardrobeItem[];
    currentOutfitItemIds: string[];
  }
): Promise<RecommendOutfitsResult> {
  const validIds = new Set(params.wardrobeSubset.map((w) => w.id));
  const data = await callWorker<{ reply?: string; outfits?: StylistRecommendedOutfit[] }>(config, {
    action: 'recommend_outfits',
    message: params.message,
    styleProfile: params.styleProfile,
    weather: params.weather,
    wardrobe: params.wardrobeSubset,
    currentOutfitItemIds: params.currentOutfitItemIds.filter((id) => validIds.has(id)),
  });

  const safeOutfits: StylistRecommendedOutfit[] = Array.isArray(data.outfits)
    ? data.outfits
        .map((outfit) => ({
          title: typeof outfit.title === 'string' ? outfit.title : 'Curated Look',
          occasion: OCCASIONS.includes(outfit.occasion) ? outfit.occasion : 'Casual',
          season: [...SEASONS, 'All Season'].includes(outfit.season)
            ? outfit.season
            : 'All Season',
          itemIds: Array.isArray(outfit.itemIds)
            ? Array.from(new Set(outfit.itemIds.filter((id) => validIds.has(id))))
            : [],
          stylingNote: typeof outfit.stylingNote === 'string' ? outfit.stylingNote : '',
          missingNote: typeof outfit.missingNote === 'string' ? outfit.missingNote : undefined,
        }))
        .filter((outfit) => outfit.itemIds.length > 0)
    : [];

  return {
    reply:
      typeof data.reply === 'string'
        ? data.reply
        : 'Here are outfits built strictly from the items you shared.',
    outfits: safeOutfits,
  };
}
