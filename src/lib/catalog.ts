import type { Category, Market } from "./types";

export const CATEGORY_LABELS: Record<Category, string> = {
  tw_semi: "台股半導體",
  tw_etf: "台股大盤 ETF",
  us_tech: "美股半導體與科技",
  us_etf: "美股大盤 ETF",
  other: "其他",
};

export const MARKET_LABELS: Record<Market, string> = {
  TW: "台股",
  US: "美股",
};

export const CORE_TICKERS: Record<
  string,
  { name: string; market: Market; category: Category }
> = {
  "2330.TW": { name: "台積電", market: "TW", category: "tw_semi" },
  "2454.TW": { name: "聯發科", market: "TW", category: "tw_semi" },
  "2308.TW": { name: "台達電", market: "TW", category: "tw_semi" },
  "2382.TW": { name: "廣達", market: "TW", category: "tw_semi" },
  "0050.TW": { name: "元大台灣50", market: "TW", category: "tw_etf" },
  "006208.TW": { name: "富邦台50", market: "TW", category: "tw_etf" },
  NVDA: { name: "NVIDIA", market: "US", category: "us_tech" },
  AMD: { name: "AMD 超微", market: "US", category: "us_tech" },
  ARM: { name: "Arm Holdings", market: "US", category: "us_tech" },
  AAPL: { name: "Apple", market: "US", category: "us_tech" },
  AVGO: { name: "Broadcom", market: "US", category: "us_tech" },
  QQQ: { name: "Invesco QQQ", market: "US", category: "us_etf" },
  VOO: { name: "Vanguard S&P 500", market: "US", category: "us_etf" },
};

const TICKER_RE = /^[A-Z0-9][A-Z0-9.^=-]{0,19}$/;

export function normalizeTicker(raw: string, market?: Market): string {
  let ticker = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!ticker) return "";
  if (market === "TW" && /^\d{4,6}$/.test(ticker)) ticker = `${ticker}.TW`;
  if (market === "TW" && /^\d{4,6}\.TWO$/.test(ticker)) return ticker;
  return ticker;
}

export function isSafeTicker(ticker: string): boolean {
  return TICKER_RE.test(ticker);
}

export function inferMarket(ticker: string, fallback: Market = "US"): Market {
  if (ticker.endsWith(".TW") || ticker.endsWith(".TWO")) return "TW";
  if (/^\d{4,6}$/.test(ticker)) return "TW";
  return fallback;
}

export function inferCategory(ticker: string, market: Market): Category {
  const known = CORE_TICKERS[ticker];
  if (known) return known.category;
  if (market === "TW") return ticker.startsWith("00") ? "tw_etf" : "tw_semi";
  return "us_tech";
}

export function defaultName(ticker: string): string {
  return CORE_TICKERS[ticker]?.name ?? ticker;
}

export function nativeCurrency(market: Market): "TWD" | "USD" {
  return market === "TW" ? "TWD" : "USD";
}
