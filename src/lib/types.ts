export type Market = "TW" | "US";

export type Category = "tw_semi" | "tw_etf" | "us_tech" | "us_etf" | "other";

export type DataScope = "production" | "preview";

export type HoldingRecord = {
  ticker: string;
  name: string;
  market: Market;
  category: Category;
  isSample: boolean;
};

export type TransactionRecord = {
  id: string;
  ticker: string;
  tradeDate: string;
  shares: number;
  price: number;
  fee: number;
  note: string;
  isSample: boolean;
};

export type Position = HoldingRecord & {
  shares: number;
  avgCost: number;
  costBasis: number;
  currency: "TWD" | "USD";
};

export type Quote = {
  symbol: string;
  price: number | null;
  previousClose: number | null;
  change: number | null;
  changePercent: number | null;
  currency: string | null;
  name: string | null;
  marketTime: string | null;
  error?: string;
};

export type QuotesPayload = {
  quotes: Record<string, Quote>;
  usdTwd: number | null;
  updatedAt: string;
  cached: boolean;
};

export type PortfolioPayload = {
  positions: Position[];
  transactions: TransactionRecord[];
  hasSampleData: boolean;
  sampleBannerDismissed: boolean;
};

export type ImportRow = {
  rowNumber: number;
  tradeDate: string;
  market: Market;
  ticker: string;
  name: string;
  category: Category;
  shares: number;
  price: number;
  fee: number;
  note: string;
  kind: "transaction" | "holding";
  errors: string[];
};

export type ImportPreview = {
  rows: ImportRow[];
  validCount: number;
  invalidCount: number;
  detectedColumns: Record<string, string>;
};
