import { randomUUID } from "node:crypto";
import {
  defaultName,
  inferCategory,
  inferMarket,
  isSafeTicker,
  nativeCurrency,
  normalizeTicker,
} from "./catalog";
import { sql } from "./db";
import type {
  Category,
  DataScope,
  HoldingRecord,
  ImportRow,
  Market,
  PortfolioPayload,
  Position,
  TransactionRecord,
} from "./types";

type HoldingRow = {
  ticker: string;
  name: string;
  market: string;
  category: string;
  is_sample: boolean;
};

type TxRow = {
  id: string;
  ticker: string;
  trade_date: string | Date;
  shares: string | number;
  price: string | number;
  fee: string | number;
  note: string;
  is_sample: boolean;
};

function asDate(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function asMarket(value: string): Market {
  return value === "TW" ? "TW" : "US";
}

function asCategory(value: string): Category {
  if (value === "tw_semi" || value === "tw_etf" || value === "us_tech" || value === "us_etf") return value;
  return "other";
}

function mapHolding(row: HoldingRow): HoldingRecord {
  return {
    ticker: row.ticker,
    name: row.name,
    market: asMarket(row.market),
    category: asCategory(row.category),
    isSample: Boolean(row.is_sample),
  };
}

function mapTx(row: TxRow): TransactionRecord {
  return {
    id: row.id,
    ticker: row.ticker,
    tradeDate: asDate(row.trade_date),
    shares: asNumber(row.shares),
    price: asNumber(row.price),
    fee: asNumber(row.fee),
    note: row.note ?? "",
    isSample: Boolean(row.is_sample),
  };
}

export function aggregatePositions(holdings: HoldingRecord[], transactions: TransactionRecord[]): Position[] {
  const byTicker = new Map<string, TransactionRecord[]>();
  for (const tx of transactions) {
    const list = byTicker.get(tx.ticker) ?? [];
    list.push(tx);
    byTicker.set(tx.ticker, list);
  }

  return holdings
    .map((holding) => {
      const txs = byTicker.get(holding.ticker) ?? [];
      const shares = txs.reduce((sum, tx) => sum + tx.shares, 0);
      const costBasis = txs.reduce((sum, tx) => sum + tx.shares * tx.price + tx.fee, 0);
      return {
        ...holding,
        shares,
        costBasis,
        avgCost: shares > 0 ? costBasis / shares : 0,
        currency: nativeCurrency(holding.market),
      };
    })
    .filter((position) => position.shares > 0)
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
}

async function readSettings(scope: DataScope): Promise<{ sampleBannerDismissed: boolean }> {
  const rows = await sql<{ value: string }>(
    "select value from app_settings where scope = $1 and key = $2",
    [scope, "sample_banner_dismissed"],
  );
  return { sampleBannerDismissed: rows[0]?.value === "true" };
}

export async function getPortfolio(scope: DataScope): Promise<PortfolioPayload> {
  const holdingRows = await sql<HoldingRow>(
    "select ticker, name, market, category, is_sample from holdings where scope = $1 order by ticker",
    [scope],
  );
  const txRows = await sql<TxRow>(
    "select id, ticker, trade_date, shares, price, fee, note, is_sample from transactions where scope = $1 order by trade_date desc, created_at desc",
    [scope],
  );
  const holdings = holdingRows.map(mapHolding);
  const transactions = txRows.map(mapTx);
  const settings = await readSettings(scope);
  return {
    positions: aggregatePositions(holdings, transactions),
    transactions,
    hasSampleData: holdings.some((h) => h.isSample) || transactions.some((t) => t.isSample),
    sampleBannerDismissed: settings.sampleBannerDismissed,
  };
}

export type TransactionInput = {
  tradeDate: string;
  market: Market;
  ticker: string;
  name?: string;
  category?: Category;
  shares: number;
  price: number;
  fee?: number;
  note?: string;
};

function validateInput(input: TransactionInput): { ticker: string; market: Market; category: Category; name: string } {
  const market = input.market === "TW" ? "TW" : "US";
  const ticker = normalizeTicker(input.ticker, market);
  if (!isSafeTicker(ticker)) throw new Error("股票代號格式不正確");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tradeDate)) throw new Error("日期格式不正確");
  if (!(input.shares > 0) || !Number.isFinite(input.shares)) throw new Error("股數必須大於 0");
  if (!(input.price > 0) || !Number.isFinite(input.price)) throw new Error("價格必須大於 0");
  const fee = input.fee ?? 0;
  if (fee < 0 || !Number.isFinite(fee)) throw new Error("手續費不可為負數");
  const category = input.category && ["tw_semi", "tw_etf", "us_tech", "us_etf", "other"].includes(input.category)
    ? input.category
    : inferCategory(ticker, market);
  const name = (input.name ?? "").trim() || defaultName(ticker);
  return { ticker, market, category, name };
}

async function upsertHolding(
  scope: DataScope,
  ticker: string,
  name: string,
  market: Market,
  category: Category,
  isSample: boolean,
) {
  await sql(
    `insert into holdings (scope, ticker, name, market, category, is_sample)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (scope, ticker) do update set
       name = excluded.name,
       market = excluded.market,
       category = excluded.category,
       is_sample = holdings.is_sample and excluded.is_sample`,
    [scope, ticker, name, market, category, isSample],
  );
}

async function pruneEmptyHoldings(scope: DataScope) {
  await sql(
    `delete from holdings
     where scope = $1
       and ticker not in (select distinct ticker from transactions where scope = $1)`,
    [scope],
  );
}

export async function createTransaction(scope: DataScope, input: TransactionInput, isSample = false) {
  const parsed = validateInput(input);
  await upsertHolding(scope, parsed.ticker, parsed.name, parsed.market, parsed.category, isSample);
  const id = randomUUID();
  await sql(
    `insert into transactions (id, scope, ticker, trade_date, shares, price, fee, note, is_sample)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      scope,
      parsed.ticker,
      input.tradeDate,
      input.shares,
      input.price,
      input.fee ?? 0,
      (input.note ?? "").slice(0, 200),
      isSample,
    ],
  );
  return id;
}

export async function updateTransaction(scope: DataScope, id: string, input: TransactionInput) {
  const existing = await sql<{ id: string }>(
    "select id from transactions where scope = $1 and id = $2",
    [scope, id],
  );
  if (!existing[0]) throw new Error("找不到這筆定期定額紀錄");
  const parsed = validateInput(input);
  await upsertHolding(scope, parsed.ticker, parsed.name, parsed.market, parsed.category, false);
  await sql(
    `update transactions
     set ticker = $3, trade_date = $4, shares = $5, price = $6, fee = $7, note = $8, is_sample = false
     where scope = $1 and id = $2`,
    [
      scope,
      id,
      parsed.ticker,
      input.tradeDate,
      input.shares,
      input.price,
      input.fee ?? 0,
      (input.note ?? "").slice(0, 200),
    ],
  );
  await pruneEmptyHoldings(scope);
}

export async function deleteTransaction(scope: DataScope, id: string) {
  const existing = await sql<{ id: string }>(
    "select id from transactions where scope = $1 and id = $2",
    [scope, id],
  );
  if (!existing[0]) throw new Error("找不到這筆定期定額紀錄");
  await sql("delete from transactions where scope = $1 and id = $2", [scope, id]);
  await pruneEmptyHoldings(scope);
}

export async function dismissSampleBanner(scope: DataScope) {
  await sql(
    `insert into app_settings (scope, key, value) values ($1, $2, $3)
     on conflict (scope, key) do update set value = excluded.value`,
    [scope, "sample_banner_dismissed", "true"],
  );
}

export async function clearSampleData(scope: DataScope) {
  await sql("delete from transactions where scope = $1 and is_sample = true", [scope]);
  await sql(
    `update holdings set is_sample = false
     where scope = $1 and is_sample = true
       and ticker in (select distinct ticker from transactions where scope = $1)`,
    [scope],
  );
  await sql("delete from holdings where scope = $1 and is_sample = true", [scope]);
  await dismissSampleBanner(scope);
}

export async function importRows(
  scope: DataScope,
  rows: ImportRow[],
  options: { clearSampleFirst?: boolean },
) {
  if (options.clearSampleFirst) await clearSampleData(scope);
  let imported = 0;
  for (const row of rows) {
    if (row.errors.length > 0) continue;
    try {
      await createTransaction(
        scope,
        {
          tradeDate: row.tradeDate,
          market: row.market === "TW" ? "TW" : "US",
          ticker: String(row.ticker ?? ""),
          name: String(row.name ?? "").slice(0, 80),
          category: row.category,
          shares: Number(row.shares),
          price: Number(row.price),
          fee: Number(row.fee ?? 0),
          note: String(row.note || (row.kind === "holding" ? "持股匯入" : "CSV 匯入")).slice(0, 200),
        },
        false,
      );
      imported += 1;
    } catch {
      // Skip rows that fail server-side validation.
    }
  }
  return imported;
}

export function parseMarket(value: unknown, ticker: string): Market {
  const raw = String(value ?? "").trim().toUpperCase();
  if (raw === "TW" || raw === "TPE" || raw === "台股" || raw === "台灣") return "TW";
  if (raw === "US" || raw === "美股" || raw === "USA") return "US";
  return inferMarket(normalizeTicker(ticker, inferMarket(ticker)));
}
