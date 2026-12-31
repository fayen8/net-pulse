"use client";

import { useMemo, useState } from "react";
import { CATEGORY_LABELS, CORE_TICKERS, defaultName, inferCategory, inferMarket, normalizeTicker } from "@/lib/catalog";
import type { Category, Market, TransactionRecord } from "@/lib/types";

export type TxFormValue = {
  tradeDate: string;
  market: Market;
  ticker: string;
  name: string;
  category: Category;
  shares: string;
  price: string;
  fee: string;
  note: string;
};

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function emptyTxForm(ticker = "", tradeDate = ""): TxFormValue {
  const market = ticker ? inferMarket(ticker) : "TW";
  const normalized = ticker ? normalizeTicker(ticker, market) : "";
  return {
    tradeDate,
    market,
    ticker: normalized,
    name: normalized ? defaultName(normalized) : "",
    category: normalized ? inferCategory(normalized, market) : "tw_semi",
    shares: "",
    price: "",
    fee: "0",
    note: "",
  };
}

export function txToForm(tx: TransactionRecord, market: Market, name: string, category: Category): TxFormValue {
  return {
    tradeDate: tx.tradeDate,
    market,
    ticker: tx.ticker,
    name,
    category,
    shares: String(tx.shares),
    price: String(tx.price),
    fee: String(tx.fee),
    note: tx.note,
  };
}

export function TxForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  busy,
}: {
  value: TxFormValue;
  onChange: (value: TxFormValue) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  busy?: boolean;
}) {
  const suggestions = useMemo(() => Object.entries(CORE_TICKERS), []);
  const [showSuggest, setShowSuggest] = useState(false);

  function patch(partial: Partial<TxFormValue>) {
    onChange({ ...value, ...partial });
  }

  function applyTicker(raw: string, market = value.market) {
    const ticker = normalizeTicker(raw, market);
    const known = CORE_TICKERS[ticker];
    patch({
      ticker,
      market: known?.market ?? market,
      name: known?.name ?? (value.name || defaultName(ticker)),
      category: known?.category ?? inferCategory(ticker, known?.market ?? market),
    });
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">日期</span>
          <input className="field" type="date" value={value.tradeDate} onChange={(e) => patch({ tradeDate: e.target.value })} required />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">市場</span>
          <select
            className="field"
            value={value.market}
            onChange={(e) => {
              const market = e.target.value as Market;
              applyTicker(value.ticker, market);
              patch({ market });
            }}
          >
            <option value="TW">台股</option>
            <option value="US">美股</option>
          </select>
        </label>
      </div>
      <label className="relative grid gap-1 text-sm">
        <span className="text-muted">股票代號</span>
        <input
          className="field"
          value={value.ticker}
          placeholder={value.market === "TW" ? "例如 2330 或 2330.TW" : "例如 NVDA"}
          onFocus={() => setShowSuggest(true)}
          onBlur={() => setTimeout(() => setShowSuggest(false), 120)}
          onChange={(e) => applyTicker(e.target.value)}
          required
        />
        {showSuggest ? (
          <div className="absolute top-[72px] z-20 max-h-48 w-full overflow-auto rounded-xl border border-line bg-elev p-1 shadow-lg">
            {suggestions
              .filter(([ticker, meta]) => meta.market === value.market && ticker.includes(value.ticker.toUpperCase()))
              .map(([ticker, meta]) => (
                <button
                  key={ticker}
                  type="button"
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-card"
                  onMouseDown={() => applyTicker(ticker, meta.market)}
                >
                  <span>{ticker}</span>
                  <span className="text-muted">{meta.name}</span>
                </button>
              ))}
          </div>
        ) : null}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">名稱</span>
          <input className="field" value={value.name} onChange={(e) => patch({ name: e.target.value })} required />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">類別</span>
          <select className="field" value={value.category} onChange={(e) => patch({ category: e.target.value as Category })}>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-muted">股數</span>
          <input className="field num" inputMode="decimal" value={value.shares} onChange={(e) => patch({ shares: e.target.value })} required />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">價格</span>
          <input className="field num" inputMode="decimal" value={value.price} onChange={(e) => patch({ price: e.target.value })} required />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted">手續費</span>
          <input className="field num" inputMode="decimal" value={value.fee} onChange={(e) => patch({ fee: e.target.value })} />
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        <span className="text-muted">備註</span>
        <input className="field" value={value.note} onChange={(e) => patch({ note: e.target.value })} placeholder="選填" />
      </label>
      <div className="flex gap-2 pt-1">
        {onCancel ? (
          <button type="button" className="btn flex-1" onClick={onCancel}>
            取消
          </button>
        ) : null}
        <button type="submit" className="btn btn-primary flex-1" disabled={busy}>
          {busy ? "儲存中…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
