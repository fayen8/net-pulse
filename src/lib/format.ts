export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("zh-TW", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatShares(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const digits = Number.isInteger(value) ? 0 : Math.min(4, (String(value).split(".")[1] ?? "").length);
  return value.toLocaleString("zh-TW", {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

export function formatMoney(value: number, currency: "TWD" | "USD"): string {
  if (!Number.isFinite(value)) return "—";
  const digits = currency === "TWD" ? (Math.abs(value) >= 100 ? 0 : 2) : 2;
  const prefix = currency === "TWD" ? "NT$" : "US$";
  const sign = value < 0 ? "-" : "";
  return `${sign}${prefix}${formatNumber(Math.abs(value), digits)}`;
}

export function formatSignedMoney(value: number, currency: "TWD" | "USD"): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatMoney(Math.abs(value), currency).replace(/^-/, "")}`;
}

export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, digits)}%`;
}

export function formatTime(iso: string | null): string {
  if (!iso) return "尚未更新";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "尚未更新";
  return date.toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function pnlClass(value: number): string {
  if (value > 0) return "text-gain";
  if (value < 0) return "text-loss";
  return "text-muted";
}
