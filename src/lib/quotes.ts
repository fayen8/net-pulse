import { isSafeTicker } from "./catalog";
import type { Quote, QuotesPayload } from "./types";

const TTL_MS = 60_000;
const MAX_SYMBOLS = 40;
const YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"] as const;

type CacheEntry = { at: number; quote: Quote };

const cacheStore = globalThis as unknown as {
  quoteCache?: Map<string, CacheEntry>;
};

function cache(): Map<string, CacheEntry> {
  cacheStore.quoteCache ??= new Map();
  return cacheStore.quoteCache;
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

async function fetchYahooChart(symbol: string): Promise<Quote> {
  let lastError = "報價暫時無法取得";
  for (const host of YAHOO_HOSTS) {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
    try {
      const response = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": "Mozilla/5.0 (compatible; NetPulse/1.0)",
        },
        cache: "no-store",
        redirect: "follow",
      });
      if (!response.ok) {
        lastError = `Yahoo Finance 回應 ${response.status}`;
        continue;
      }
      const payload = (await response.json()) as {
        chart?: {
          result?: Array<{
            meta?: Record<string, unknown>;
          }>;
          error?: { description?: string };
        };
      };
      const meta = payload.chart?.result?.[0]?.meta;
      if (!meta) {
        lastError = payload.chart?.error?.description || "找不到此代號的報價";
        continue;
      }
      const price = num(meta.regularMarketPrice) ?? num(meta.fulldayPrice);
      const reportedChangePercent = num(meta.regularMarketChangePercent);
      // range=1d makes chartPreviousClose the prior session close. range=5d would
      // instead return the close from the start of the chart window.
      const previousClose =
        num(meta.previousClose) ??
        num(meta.chartPreviousClose) ??
        (price !== null && reportedChangePercent !== null
          ? price / (1 + reportedChangePercent / 100)
          : null);
      const change =
        price !== null && previousClose !== null ? price - previousClose : num(meta.fulldayChange);
      const changePercent =
        reportedChangePercent ??
        (price !== null && previousClose ? ((price - previousClose) / previousClose) * 100 : null);
      const marketTimeRaw = num(meta.regularMarketTime);
      return {
        symbol,
        price,
        previousClose,
        change,
        changePercent,
        currency: typeof meta.currency === "string" ? meta.currency : null,
        name:
          (typeof meta.shortName === "string" && meta.shortName) ||
          (typeof meta.longName === "string" && meta.longName) ||
          null,
        marketTime: marketTimeRaw ? new Date(marketTimeRaw * 1000).toISOString() : null,
      };
    } catch {
      lastError = "連線 Yahoo Finance 失敗";
    }
  }
  return {
    symbol,
    price: null,
    previousClose: null,
    change: null,
    changePercent: null,
    currency: null,
    name: null,
    marketTime: null,
    error: lastError,
  };
}

export function parseSymbols(raw: string | null): string[] {
  if (!raw) return [];
  const unique = new Set<string>();
  for (const part of raw.split(",")) {
    const symbol = part.trim().toUpperCase();
    if (!symbol) continue;
    if (symbol !== "TWD=X" && !isSafeTicker(symbol)) continue;
    unique.add(symbol);
    if (unique.size >= MAX_SYMBOLS) break;
  }
  return [...unique];
}

export async function getQuotes(symbols: string[], refresh = false): Promise<QuotesPayload> {
  const wanted = [...new Set(symbols.filter((s) => s === "TWD=X" || isSafeTicker(s)))].slice(0, MAX_SYMBOLS);
  if (!wanted.includes("TWD=X")) wanted.push("TWD=X");

  const now = Date.now();
  const quotes: Record<string, Quote> = {};
  const missing: string[] = [];
  let cached = true;

  for (const symbol of wanted) {
    const hit = cache().get(symbol);
    if (!refresh && hit && now - hit.at < TTL_MS) {
      quotes[symbol] = hit.quote;
    } else {
      missing.push(symbol);
      cached = false;
    }
  }

  const fetched = await Promise.all(missing.map((symbol) => fetchYahooChart(symbol)));
  for (const quote of fetched) {
    quotes[quote.symbol] = quote;
    if (!quote.error) cache().set(quote.symbol, { at: Date.now(), quote });
  }

  const fx = quotes["TWD=X"]?.price ?? null;
  return {
    quotes,
    usdTwd: fx,
    updatedAt: new Date().toISOString(),
    cached: cached && missing.length === 0,
  };
}
