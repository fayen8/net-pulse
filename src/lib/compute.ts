import { CATEGORY_LABELS } from "./catalog";
import type { Category, Position, Quote } from "./types";

export type DisplayCurrency = "TWD" | "USD";

export type ValuedPosition = Position & {
  price: number | null;
  previousClose: number | null;
  changePercent: number | null;
  marketValueNative: number | null;
  marketValue: number | null;
  costDisplay: number | null;
  pnl: number | null;
  pnlPercent: number | null;
  dayChange: number | null;
  quoteError?: string;
};

export function convertAmount(
  amount: number,
  from: "TWD" | "USD",
  to: DisplayCurrency,
  usdTwd: number | null,
): number | null {
  if (from === to) return amount;
  if (!usdTwd || usdTwd <= 0) return null;
  return from === "USD" ? amount * usdTwd : amount / usdTwd;
}

export function valuePositions(
  positions: Position[],
  quotes: Record<string, Quote>,
  display: DisplayCurrency,
  usdTwd: number | null,
): ValuedPosition[] {
  return positions.map((position) => {
    const quote = quotes[position.ticker];
    const price = quote?.price ?? null;
    const previousClose = quote?.previousClose ?? null;
    const marketValueNative = price !== null ? price * position.shares : null;
    const dayNative =
      price !== null && previousClose !== null ? (price - previousClose) * position.shares : null;
    const marketValue =
      marketValueNative !== null
        ? convertAmount(marketValueNative, position.currency, display, usdTwd)
        : null;
    const costDisplay = convertAmount(position.costBasis, position.currency, display, usdTwd);
    const pnl = marketValue !== null && costDisplay !== null ? marketValue - costDisplay : null;
    const pnlPercent =
      pnl !== null && costDisplay && costDisplay !== 0 ? (pnl / costDisplay) * 100 : null;
    const dayChange =
      dayNative !== null ? convertAmount(dayNative, position.currency, display, usdTwd) : null;
    return {
      ...position,
      price,
      previousClose,
      changePercent: quote?.changePercent ?? null,
      marketValueNative,
      marketValue,
      costDisplay,
      pnl,
      pnlPercent,
      dayChange,
      quoteError: quote?.error,
    };
  });
}

export function sumKnown(values: Array<number | null>): number {
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

export type Slice = { key: string; label: string; value: number; color: string };

const PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
  "var(--chart-8)",
  "var(--chart-9)",
  "var(--chart-10)",
];

export function allocationSlices(
  positions: ValuedPosition[],
  mode: "market" | "category" | "holding",
): Slice[] {
  const buckets = new Map<string, { label: string; value: number }>();
  for (const position of positions) {
    const value = position.marketValue ?? 0;
    if (value <= 0) continue;
    let key = position.ticker;
    let label = `${position.ticker} ${position.name}`;
    if (mode === "market") {
      key = position.market;
      label = position.market === "TW" ? "台股" : "美股";
    } else if (mode === "category") {
      key = position.category;
      label = CATEGORY_LABELS[position.category as Category] ?? position.category;
    }
    const current = buckets.get(key) ?? { label, value: 0 };
    current.value += value;
    buckets.set(key, current);
  }

  let entries = [...buckets.entries()].map(([key, item]) => ({ key, ...item }));
  entries.sort((a, b) => b.value - a.value);
  if (mode === "holding" && entries.length > 6) {
    const top = entries.slice(0, 5);
    const rest = entries.slice(5).reduce((sum, item) => sum + item.value, 0);
    entries = [...top, { key: "other", label: "其他持股", value: rest }];
  }
  return entries.map((entry, index) => ({
    ...entry,
    color: PALETTE[index % PALETTE.length],
  }));
}
