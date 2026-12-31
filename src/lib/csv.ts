import Papa from "papaparse";
import {
  defaultName,
  inferCategory,
  inferMarket,
  isSafeTicker,
  normalizeTicker,
} from "./catalog";
import type { Category, ImportPreview, ImportRow, Market } from "./types";

const MAX_ROWS = 2000;

const COLUMN_ALIASES: Record<string, string[]> = {
  ticker: ["ticker", "symbol", "code", "stock", "股票代號", "代號", "代碼", "證券代號", "ticker symbol"],
  name: ["name", "company", "股票名稱", "名稱", "證券名稱", "holding"],
  shares: ["shares", "quantity", "qty", "units", "股數", "數量", "持股數", "持有股數"],
  price: ["price", "avg price", "average price", "average cost", "avg cost", "cost", "成交價", "均價", "平均成本", "買入價", "價格"],
  date: ["date", "trade date", "datetime", "日期", "成交日", "交易日", "買入日期"],
  fee: ["fee", "commission", "fees", "手續費", "費用"],
  note: ["note", "notes", "memo", "comment", "備註", "說明"],
  market: ["market", "exchange", "市場", "交易所"],
  category: ["category", "sector", "類別", "分類", "產業"],
  currency: ["currency", "幣別", "貨幣"],
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function detectColumns(headers: string[]): Record<string, string> {
  const detected: Record<string, string> = {};
  const normalized = headers.map((header) => ({ raw: header, key: normalizeHeader(header) }));
  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    const match = normalized.find((header) => aliases.includes(header.key));
    if (match) detected[field] = match.raw;
  }
  return detected;
}

function cell(row: Record<string, string>, columns: Record<string, string>, field: string): string {
  const header = columns[field];
  if (!header) return "";
  return String(row[header] ?? "").trim();
}

function parseNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[,，\s]/g, "").replace(/[^0-9.+-]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function parseDate(raw: string): string | null {
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (iso) {
    const y = iso[1];
    const m = iso[2].padStart(2, "0");
    const d = iso[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const tw = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (tw) {
    return `${tw[3]}-${tw[1].padStart(2, "0")}-${tw[2].padStart(2, "0")}`;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return null;
}

function parseMarket(raw: string, ticker: string): Market {
  const value = raw.trim().toUpperCase();
  if (["TW", "TPE", "TWSE", "TWO", "台股", "台灣"].includes(value) || raw.includes("台")) return "TW";
  if (["US", "USA", "NYSE", "NASDAQ", "美股"].includes(value) || raw.includes("美")) return "US";
  return inferMarket(ticker);
}

function parseCategory(raw: string, ticker: string, market: Market): Category {
  const value = raw.trim();
  if (value.includes("台股半導體") || value === "tw_semi") return "tw_semi";
  if (value.includes("台股大盤") || value === "tw_etf") return "tw_etf";
  if (value.includes("美股半導體") || value.includes("美股科技") || value === "us_tech") return "us_tech";
  if (value.includes("美股大盤") || value === "us_etf") return "us_etf";
  if (value.includes("其他") || value === "other") return "other";
  return inferCategory(ticker, market);
}

export function parseCsvText(text: string): ImportPreview {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
  });
  const headers = parsed.meta.fields ?? [];
  const detectedColumns = detectColumns(headers);
  const rows: ImportRow[] = [];

  parsed.data.slice(0, MAX_ROWS).forEach((raw, index) => {
    const errors: string[] = [];
    const tickerRaw = cell(raw, detectedColumns, "ticker");
    const market = parseMarket(cell(raw, detectedColumns, "market"), tickerRaw);
    const ticker = normalizeTicker(tickerRaw, market);
    const shares = parseNumber(cell(raw, detectedColumns, "shares"));
    const price = parseNumber(cell(raw, detectedColumns, "price"));
    const fee = parseNumber(cell(raw, detectedColumns, "fee")) ?? 0;
    const dateRaw = cell(raw, detectedColumns, "date");
    const tradeDate = parseDate(dateRaw) ?? new Date().toISOString().slice(0, 10);
    const name = cell(raw, detectedColumns, "name") || defaultName(ticker);
    const category = parseCategory(cell(raw, detectedColumns, "category"), ticker, market);
    const note = cell(raw, detectedColumns, "note");
    const kind = dateRaw ? "transaction" : "holding";

    if (!detectedColumns.ticker) errors.push("找不到股票代號欄");
    if (!ticker || !isSafeTicker(ticker)) errors.push("股票代號無效");
    if (shares === null || shares <= 0) errors.push("股數無效");
    if (price === null || price <= 0) errors.push("價格或平均成本無效");
    if (fee < 0) errors.push("手續費無效");
    if (dateRaw && !parseDate(dateRaw)) errors.push("日期無效");

    rows.push({
      rowNumber: index + 2,
      tradeDate,
      market,
      ticker,
      name,
      category,
      shares: shares ?? 0,
      price: price ?? 0,
      fee,
      note,
      kind,
      errors,
    });
  });

  return {
    rows,
    validCount: rows.filter((row) => row.errors.length === 0).length,
    invalidCount: rows.filter((row) => row.errors.length > 0).length,
    detectedColumns,
  };
}
