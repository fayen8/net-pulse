"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AllocationChart } from "@/components/allocation-chart";
import { emptyTxForm, todayIso, TxForm, txToForm, type TxFormValue } from "@/components/tx-form";
import { CATEGORY_LABELS } from "@/lib/catalog";
import {
  allocationSlices,
  sumKnown,
  valuePositions,
  type DisplayCurrency,
  type ValuedPosition,
} from "@/lib/compute";
import {
  formatMoney,
  formatNumber,
  formatPercent,
  formatShares,
  formatSignedMoney,
  formatTime,
  pnlClass,
} from "@/lib/format";
import type { ImportPreview, PortfolioPayload, QuotesPayload, TransactionRecord } from "@/lib/types";

type Tab = "overview" | "holdings" | "dca" | "sync";
type MarketFilter = "all" | "TW" | "US";
type SortKey = "value" | "return" | "pnl";
type AllocMode = "market" | "category" | "holding";

const TABS: { id: Tab; label: string; href: string }[] = [
  { id: "overview", label: "總覽", href: "/" },
  { id: "holdings", label: "持股", href: "/holdings" },
  { id: "dca", label: "定期定額", href: "/dca" },
  { id: "sync", label: "同步", href: "/sync" },
];

function tabFromPath(pathname: string): Tab {
  if (pathname.startsWith("/holdings")) return "holdings";
  if (pathname.startsWith("/dca")) return "dca";
  if (pathname.startsWith("/sync")) return "sync";
  return "overview";
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "請求失敗");
  return data;
}

export function PortfolioApp({ initialTab }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab ?? "overview");
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [currency, setCurrency] = useState<DisplayCurrency>("TWD");
  const [portfolio, setPortfolio] = useState<PortfolioPayload | null>(null);
  const [quotes, setQuotes] = useState<QuotesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [marketFilter, setMarketFilter] = useState<MarketFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("value");
  const [allocMode, setAllocMode] = useState<AllocMode>("market");
  const [selected, setSelected] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TransactionRecord | null>(null);
  const [form, setForm] = useState<TxFormValue>(emptyTxForm());
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [clearSampleFirst, setClearSampleFirst] = useState(true);
  const [importBusy, setImportBusy] = useState(false);

  const loadPortfolio = useCallback(async () => {
    const data = await api<PortfolioPayload>("/api/portfolio");
    setPortfolio(data);
    return data;
  }, []);

  const loadQuotes = useCallback(async (tickers: string[], refresh = false) => {
    const symbols = [...tickers, "TWD=X"].join(",");
    const data = await api<QuotesPayload>(`/api/quotes?symbols=${encodeURIComponent(symbols)}${refresh ? "&refresh=1" : ""}`);
    setQuotes(data);
    return data;
  }, []);

  const reload = useCallback(
    async (refresh = false) => {
      const data = await loadPortfolio();
      await loadQuotes(
        data.positions.map((position) => position.ticker),
        refresh,
      );
    },
    [loadPortfolio, loadQuotes],
  );

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const storedTheme = window.localStorage.getItem("theme");
      const storedCurrency = window.localStorage.getItem("currency");
      const nextTheme = storedTheme === "dark" ? "dark" : "light";
      setTheme(nextTheme);
      document.documentElement.dataset.theme = nextTheme;
      if (storedCurrency === "USD" || storedCurrency === "TWD") setCurrency(storedCurrency);
      setTab(tabFromPath(window.location.pathname));
    });
    void Promise.resolve()
      .then(() => reload())
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "載入失敗"))
      .finally(() => setLoading(false));
    return () => window.cancelAnimationFrame(frame);
  }, [reload]);

  useEffect(() => {
    const onPop = () => setTab(tabFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function go(next: Tab) {
    const href = TABS.find((item) => item.id === next)?.href ?? "/";
    window.history.pushState({}, "", href);
    setTab(next);
    setSelected(null);
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("theme", next);
  }

  function toggleCurrency() {
    const next = currency === "TWD" ? "USD" : "TWD";
    setCurrency(next);
    window.localStorage.setItem("currency", next);
  }

  const valued = useMemo(() => {
    if (!portfolio) return [];
    return valuePositions(portfolio.positions, quotes?.quotes ?? {}, currency, quotes?.usdTwd ?? null);
  }, [portfolio, quotes, currency]);

  const filtered = useMemo(() => {
    const list = valued.filter((position) => marketFilter === "all" || position.market === marketFilter);
    return [...list].sort((a, b) => {
      if (sortKey === "return") return (b.pnlPercent ?? -Infinity) - (a.pnlPercent ?? -Infinity);
      if (sortKey === "pnl") return (b.pnl ?? -Infinity) - (a.pnl ?? -Infinity);
      return (b.marketValue ?? -Infinity) - (a.marketValue ?? -Infinity);
    });
  }, [valued, marketFilter, sortKey]);

  const totals = useMemo(() => {
    const marketValue = sumKnown(valued.map((item) => item.marketValue));
    const cost = sumKnown(valued.map((item) => item.costDisplay));
    const pnl = marketValue - cost;
    const day = sumKnown(valued.map((item) => item.dayChange));
    return {
      marketValue,
      cost,
      pnl,
      pnlPercent: cost ? (pnl / cost) * 100 : 0,
      day,
      dayPercent: marketValue - day ? (day / (marketValue - day)) * 100 : 0,
    };
  }, [valued]);

  const movers = useMemo(() => {
    const withChange = valued.filter((item) => item.changePercent !== null);
    const sorted = [...withChange].sort((a, b) => (b.changePercent ?? 0) - (a.changePercent ?? 0));
    return { gainer: sorted[0] ?? null, loser: sorted[sorted.length - 1] ?? null };
  }, [valued]);

  const selectedPosition = valued.find((item) => item.ticker === selected) ?? null;
  const selectedTxs = (portfolio?.transactions ?? []).filter((tx) => tx.ticker === selected);

  async function refreshQuotes() {
    if (!portfolio) return;
    setRefreshing(true);
    try {
      await loadQuotes(
        portfolio.positions.map((position) => position.ticker),
        true,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "重新整理失敗");
    } finally {
      setRefreshing(false);
    }
  }

  async function dismissBanner() {
    await api("/api/settings", { method: "POST", body: "{}" });
    setPortfolio((current) => (current ? { ...current, sampleBannerDismissed: true } : current));
  }

  function openCreate(ticker?: string) {
    setEditing(null);
    setForm(emptyTxForm(ticker, todayIso()));
    setFormOpen(true);
  }

  function openEdit(tx: TransactionRecord) {
    const position = portfolio?.positions.find((item) => item.ticker === tx.ticker);
    setEditing(tx);
    setForm(txToForm(tx, position?.market ?? "US", position?.name ?? tx.ticker, position?.category ?? "other"));
    setFormOpen(true);
  }

  async function saveForm() {
    setBusy(true);
    setError("");
    try {
      const payload = {
        tradeDate: form.tradeDate,
        market: form.market,
        ticker: form.ticker,
        name: form.name,
        category: form.category,
        shares: Number(form.shares),
        price: Number(form.price),
        fee: Number(form.fee || 0),
        note: form.note,
      };
      if (editing) {
        await api(`/api/transactions/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await api("/api/transactions", { method: "POST", body: JSON.stringify(payload) });
      }
      setFormOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗");
    } finally {
      setBusy(false);
    }
  }

  async function removeTx(id: string) {
    setBusy(true);
    try {
      await api(`/api/transactions/${id}`, { method: "DELETE" });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "刪除失敗");
    } finally {
      setBusy(false);
    }
  }

  async function clearSample() {
    setBusy(true);
    try {
      await api("/api/sample/clear", { method: "POST", body: "{}" });
      setConfirmClear(false);
      setSelected(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "清空失敗");
    } finally {
      setBusy(false);
    }
  }

  async function previewSheet() {
    setImportBusy(true);
    setError("");
    try {
      const data = await api<ImportPreview>("/api/import/preview", {
        method: "POST",
        body: JSON.stringify({ url: sheetUrl }),
      });
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "預覽失敗");
    } finally {
      setImportBusy(false);
    }
  }

  async function previewFile(file: File) {
    setImportBusy(true);
    setError("");
    try {
      const csv = await file.text();
      const data = await api<ImportPreview>("/api/import/preview", {
        method: "POST",
        body: JSON.stringify({ csv }),
      });
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "預覽失敗");
    } finally {
      setImportBusy(false);
    }
  }

  async function commitImport() {
    if (!preview) return;
    setImportBusy(true);
    try {
      await api("/api/import/commit", {
        method: "POST",
        body: JSON.stringify({ rows: preview.rows, clearSampleFirst }),
      });
      setPreview(null);
      await reload(true);
      go("holdings");
    } catch (err) {
      setError(err instanceof Error ? err.message : "匯入失敗");
    } finally {
      setImportBusy(false);
    }
  }

  const showBanner = Boolean(portfolio?.hasSampleData && !portfolio.sampleBannerDismissed);

  return (
    <div className="app-shell">
      <div className="mx-auto flex min-h-dvh max-w-6xl">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line px-4 py-6 md:flex">
          <div className="px-2">
            <h1 className="text-xl font-semibold tracking-tight">NetPulse</h1>
            <p className="mt-1 text-sm text-muted">台股與美股定期定額</p>
          </div>
          <nav className="mt-8 grid gap-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                className={`nav-item rounded-xl px-3 text-left ${tab === item.id ? "active bg-card" : ""}`}
                onClick={() => go(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] px-4 py-3 backdrop-blur">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-semibold tracking-tight">NetPulse</h1>
                <p className="text-xs text-muted">台股與美股定期定額</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button className="btn px-2.5 text-sm" onClick={toggleCurrency} aria-label="切換顯示幣別">
                  {currency}
                </button>
                <button className="btn px-2.5 text-sm" onClick={toggleTheme} aria-label="切換深淺色">
                  {theme === "dark" ? "淺色" : "深色"}
                </button>
                <button className="btn btn-primary px-2.5 text-sm" onClick={refreshQuotes} disabled={refreshing}>
                  {refreshing ? "更新中" : "重新整理"}
                </button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span>最後更新 {formatTime(quotes?.updatedAt ?? null)}</span>
              <span className="num">美元／台幣 {quotes?.usdTwd ? formatNumber(quotes.usdTwd, 3) : "—"}</span>
            </div>
          </header>

          <main className="safe-bottom px-4 py-4">
            {showBanner ? (
              <div className="card mb-4 flex items-start justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">目前為範例資料</p>
                  <p className="mt-1 text-sm text-muted">
                    這些是預載的 13 檔核心持股，方便你先熟悉畫面。你可以編輯、清空，或到「同步」用 Google 試算表／Snowball CSV 換成真實部位。
                  </p>
                </div>
                <button className="btn shrink-0 px-3" onClick={dismissBanner}>
                  知道了
                </button>
              </div>
            ) : null}

            {error ? <div className="card mb-4 border-[color-mix(in_srgb,var(--loss)_40%,var(--border))] p-3 text-sm text-loss">{error}</div> : null}
            {loading ? <p className="py-16 text-center text-muted">載入持股與即時報價中…</p> : null}

            {!loading && tab === "overview" ? (
              <Overview
                totals={totals}
                currency={currency}
                slices={allocationSlices(valued, allocMode)}
                allocMode={allocMode}
                onAllocMode={setAllocMode}
                gainer={movers.gainer}
                loser={movers.loser}
                empty={valued.length === 0}
              />
            ) : null}

            {!loading && tab === "holdings" ? (
              <Holdings
                positions={filtered}
                currency={currency}
                marketFilter={marketFilter}
                sortKey={sortKey}
                onMarketFilter={setMarketFilter}
                onSortKey={setSortKey}
                onSelect={setSelected}
              />
            ) : null}

            {!loading && tab === "dca" ? (
              <DcaLog
                transactions={portfolio?.transactions ?? []}
                positions={portfolio?.positions ?? []}
                onAdd={() => openCreate()}
                onEdit={openEdit}
                onDelete={removeTx}
                onClear={() => setConfirmClear(true)}
                hasSample={Boolean(portfolio?.hasSampleData)}
              />
            ) : null}

            {!loading && tab === "sync" ? (
              <SyncPanel
                sheetUrl={sheetUrl}
                onSheetUrl={setSheetUrl}
                preview={preview}
                importBusy={importBusy}
                clearSampleFirst={clearSampleFirst}
                onClearSampleFirst={setClearSampleFirst}
                onPreviewSheet={previewSheet}
                onPreviewFile={previewFile}
                onCommit={commitImport}
              />
            ) : null}
          </main>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_srgb,var(--bg-elev)_94%,transparent)] px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {TABS.map((item) => (
            <button key={item.id} className={`nav-item ${tab === item.id ? "active" : ""}`} onClick={() => go(item.id)}>
              <span className="block text-sm font-medium">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {selectedPosition ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={() => setSelected(null)}>
          <div className="card max-h-[88dvh] w-full max-w-lg overflow-auto rounded-b-none p-4 md:rounded-[18px]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">{selectedPosition.ticker}</p>
                <h3 className="text-xl font-semibold">{selectedPosition.name}</h3>
                {selectedPosition.isSample ? <span className="mt-1 inline-block text-xs text-accent">範例資料</span> : null}
              </div>
              <button className="btn px-3" onClick={() => setSelected(null)}>
                關閉
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Stat label="股數" value={formatShares(selectedPosition.shares)} />
              <Stat label="平均成本" value={formatNumber(selectedPosition.avgCost, 2)} />
              <Stat label="現價" value={selectedPosition.price !== null ? formatNumber(selectedPosition.price, 2) : "—"} />
              <Stat
                label="未實現損益"
                value={selectedPosition.pnl !== null ? formatSignedMoney(selectedPosition.pnl, currency) : "—"}
                tone={selectedPosition.pnl ?? 0}
              />
            </div>
            <button className="btn btn-primary mt-4 w-full" onClick={() => openCreate(selectedPosition.ticker)}>
              新增定期定額
            </button>
            <h4 className="mt-5 mb-2 font-medium">定期定額紀錄</h4>
            <div className="grid gap-2">
              {selectedTxs.map((tx) => (
                <div key={tx.id} className="rounded-xl border border-line px-3 py-2 text-sm">
                  <div className="flex justify-between">
                    <span>{tx.tradeDate}</span>
                    <span className="num">
                      {formatShares(tx.shares)} 股 · {formatNumber(tx.price, 2)}
                    </span>
                  </div>
                  {tx.note ? <p className="mt-1 text-muted">{tx.note}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {formOpen ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 md:items-center">
          <div className="card max-h-[92dvh] w-full max-w-lg overflow-auto rounded-b-none p-4 md:rounded-[18px]">
            <h3 className="mb-3 text-lg font-semibold">{editing ? "編輯定期定額" : "新增定期定額"}</h3>
            <TxForm value={form} onChange={setForm} onSubmit={saveForm} onCancel={() => setFormOpen(false)} submitLabel={editing ? "儲存變更" : "新增紀錄"} busy={busy} />
          </div>
        </div>
      ) : null}

      {confirmClear ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4">
          <div className="card w-full max-w-sm p-4">
            <h3 className="text-lg font-semibold">清空範例資料</h3>
            <p className="mt-2 text-sm text-muted">這會刪除所有標示為範例的持股與定期定額紀錄，方便你從頭建立真實部位。此動作無法復原。</p>
            <div className="mt-4 flex gap-2">
              <button className="btn flex-1" onClick={() => setConfirmClear(false)}>
                取消
              </button>
              <button className="btn btn-danger flex-1" onClick={clearSample} disabled={busy}>
                確認清空
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: number }) {
  return (
    <div className="rounded-xl border border-line px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className={`num mt-1 font-medium ${tone !== undefined ? pnlClass(tone) : ""}`}>{value}</p>
    </div>
  );
}

function Overview({
  totals,
  currency,
  slices,
  allocMode,
  onAllocMode,
  gainer,
  loser,
  empty,
}: {
  totals: { marketValue: number; cost: number; pnl: number; pnlPercent: number; day: number; dayPercent: number };
  currency: DisplayCurrency;
  slices: ReturnType<typeof allocationSlices>;
  allocMode: AllocMode;
  onAllocMode: (mode: AllocMode) => void;
  gainer: ValuedPosition | null;
  loser: ValuedPosition | null;
  empty: boolean;
}) {
  if (empty) {
    return (
      <div className="card p-8 text-center">
        <h3 className="text-lg font-semibold">尚無持股</h3>
        <p className="mt-2 text-sm text-muted">到「定期定額」新增第一筆買進，或到「同步」匯入試算表／CSV。</p>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <section className="card p-4">
        <p className="text-sm text-muted">總市值</p>
        <p className="num mt-1 text-3xl font-semibold tracking-tight">{formatMoney(totals.marketValue, currency)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Stat label="總成本" value={formatMoney(totals.cost, currency)} />
          <Stat label="未實現損益" value={`${formatSignedMoney(totals.pnl, currency)}（${formatPercent(totals.pnlPercent)}）`} tone={totals.pnl} />
          <Stat label="今日漲跌" value={`${formatSignedMoney(totals.day, currency)}（${formatPercent(totals.dayPercent)}）`} tone={totals.day} />
          <Stat label="未實現報酬率" value={formatPercent(totals.pnlPercent)} tone={totals.pnlPercent} />
        </div>
      </section>

      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-semibold">資產配置</h3>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["market", "市場"],
              ["category", "類別"],
              ["holding", "個股前幾大"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={`pill ${allocMode === id ? "active" : ""}`} onClick={() => onAllocMode(id)}>
              {label}
            </button>
          ))}
        </div>
        <AllocationChart slices={slices} currency={currency} />
      </section>

      <section className="grid grid-cols-2 gap-3">
        <MoverCard title="今日最強" position={gainer} />
        <MoverCard title="今日最弱" position={loser} />
      </section>
    </div>
  );
}

function MoverCard({ title, position }: { title: string; position: ValuedPosition | null }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-muted">{title}</p>
      {position ? (
        <>
          <p className="mt-2 font-semibold">{position.name}</p>
          <p className="text-xs text-muted">{position.ticker}</p>
          <p className={`num mt-2 text-lg font-semibold ${pnlClass(position.changePercent ?? 0)}`}>
            {formatPercent(position.changePercent ?? 0)}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-muted">尚無漲跌資料</p>
      )}
    </div>
  );
}

function Holdings({
  positions,
  currency,
  marketFilter,
  sortKey,
  onMarketFilter,
  onSortKey,
  onSelect,
}: {
  positions: ValuedPosition[];
  currency: DisplayCurrency;
  marketFilter: MarketFilter;
  sortKey: SortKey;
  onMarketFilter: (value: MarketFilter) => void;
  onSortKey: (value: SortKey) => void;
  onSelect: (ticker: string) => void;
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "全部"],
            ["TW", "台股"],
            ["US", "美股"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`pill ${marketFilter === id ? "active" : ""}`} onClick={() => onMarketFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["value", "依市值"],
            ["return", "依報酬率"],
            ["pnl", "依損益金額"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`pill ${sortKey === id ? "active" : ""}`} onClick={() => onSortKey(id)}>
            {label}
          </button>
        ))}
      </div>
      {positions.length === 0 ? (
        <div className="card p-8 text-center text-muted">這個篩選條件下沒有持股</div>
      ) : (
        positions.map((position) => (
          <button key={position.ticker} className="card w-full p-4 text-left" onClick={() => onSelect(position.ticker)}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold leading-snug">{position.name}</p>
                <p className="text-xs text-muted">
                  {position.ticker} · {CATEGORY_LABELS[position.category]}
                  {position.isSample ? (
                    <>
                      {" · "}
                      <span className="whitespace-nowrap text-accent">範例資料</span>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="num font-semibold whitespace-nowrap">{position.marketValue !== null ? formatMoney(position.marketValue, currency) : "—"}</p>
                <p className={`num text-sm whitespace-nowrap ${pnlClass(position.pnl ?? 0)}`}>
                  {position.pnl !== null ? formatSignedMoney(position.pnl, currency) : "—"} · {formatPercent(position.pnlPercent ?? 0)}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              <span className="num">股數 {formatShares(position.shares)}</span>
              <span className="num">均價 {formatNumber(position.avgCost, 2)}</span>
              <span className="num">
                現價 {position.price !== null ? formatNumber(position.price, 2) : "—"}
                {position.changePercent !== null ? ` · ${formatPercent(position.changePercent)}` : ""}
              </span>
            </div>
          </button>
        ))
      )}
    </div>
  );
}

function DcaLog({
  transactions,
  positions,
  onAdd,
  onEdit,
  onDelete,
  onClear,
  hasSample,
}: {
  transactions: TransactionRecord[];
  positions: PortfolioPayload["positions"];
  onAdd: () => void;
  onEdit: (tx: TransactionRecord) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  hasSample: boolean;
}) {
  const names = new Map(positions.map((position) => [position.ticker, position.name]));
  return (
    <div className="grid gap-3">
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" onClick={onAdd}>
          新增定期定額
        </button>
        {hasSample ? (
          <button className="btn btn-danger" onClick={onClear}>
            清空範例資料
          </button>
        ) : null}
      </div>
      {transactions.length === 0 ? (
        <div className="card p-8 text-center text-muted">尚無定期定額紀錄</div>
      ) : (
        transactions.map((tx) => (
          <div key={tx.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {names.get(tx.ticker) ?? tx.ticker} <span className="text-sm text-muted">{tx.ticker}</span>
                </p>
                <p className="text-xs text-muted">
                  {tx.tradeDate}
                  {tx.isSample ? " · 範例資料" : ""}
                </p>
              </div>
              <p className="num text-sm">
                {formatShares(tx.shares)} 股 · {formatNumber(tx.price, 2)}
              </p>
            </div>
            <p className="mt-2 text-sm text-muted">
              手續費 {formatNumber(tx.fee, 2)}
              {tx.note ? ` · ${tx.note}` : ""}
            </p>
            <div className="mt-3 flex gap-2">
              <button className="btn flex-1" onClick={() => onEdit(tx)}>
                編輯
              </button>
              <button className="btn btn-danger flex-1" onClick={() => onDelete(tx.id)}>
                刪除
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function SyncPanel({
  sheetUrl,
  onSheetUrl,
  preview,
  importBusy,
  clearSampleFirst,
  onClearSampleFirst,
  onPreviewSheet,
  onPreviewFile,
  onCommit,
}: {
  sheetUrl: string;
  onSheetUrl: (value: string) => void;
  preview: ImportPreview | null;
  importBusy: boolean;
  clearSampleFirst: boolean;
  onClearSampleFirst: (value: boolean) => void;
  onPreviewSheet: () => void;
  onPreviewFile: (file: File) => void;
  onCommit: () => void;
}) {
  return (
    <div className="grid gap-4">
      <section className="card p-4">
        <h3 className="font-semibold">Google 試算表同步</h3>
        <p className="mt-1 text-sm text-muted">貼上共用連結或已發布的 CSV 連結。試算表需允許知道連結的人檢視。</p>
        <input
          className="field mt-3"
          value={sheetUrl}
          onChange={(e) => onSheetUrl(e.target.value)}
          placeholder="https://docs.google.com/spreadsheets/d/..."
        />
        <button className="btn btn-primary mt-3 w-full" onClick={onPreviewSheet} disabled={importBusy || !sheetUrl.trim()}>
          {importBusy ? "讀取中…" : "預覽試算表"}
        </button>
      </section>

      <section className="card p-4">
        <h3 className="font-semibold">Snowball CSV 匯入</h3>
        <p className="mt-1 text-sm text-muted">上傳 CSV 後會自動辨識代號、股數、均價、日期等常見欄位。</p>
        <label className="btn mt-3 flex w-full cursor-pointer items-center justify-center">
          選擇 CSV 檔
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPreviewFile(file);
            }}
          />
        </label>
      </section>

      {preview ? (
        <section className="card p-4">
          <h3 className="font-semibold">匯入預覽</h3>
          <p className="mt-1 text-sm text-muted">
            可匯入 {preview.validCount} 筆，無法匯入 {preview.invalidCount} 筆
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={clearSampleFirst} onChange={(e) => onClearSampleFirst(e.target.checked)} />
            匯入前先清空範例資料
          </label>
          <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-line">
            <table className="w-full text-left text-xs">
              <thead className="bg-card-2 text-muted">
                <tr>
                  <th className="px-2 py-2">列</th>
                  <th className="px-2 py-2">代號</th>
                  <th className="px-2 py-2">股數</th>
                  <th className="px-2 py-2">價格</th>
                  <th className="px-2 py-2">狀態</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 50).map((row) => (
                  <tr key={`${row.rowNumber}-${row.ticker}`} className="border-t border-line">
                    <td className="num px-2 py-2">{row.rowNumber}</td>
                    <td className="px-2 py-2">{row.ticker || "—"}</td>
                    <td className="num px-2 py-2">{row.shares || "—"}</td>
                    <td className="num px-2 py-2">{row.price || "—"}</td>
                    <td className="px-2 py-2">{row.errors[0] ?? "可匯入"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn btn-primary mt-3 w-full" onClick={onCommit} disabled={importBusy || preview.validCount === 0}>
            一鍵匯入
          </button>
        </section>
      ) : null}
    </div>
  );
}
