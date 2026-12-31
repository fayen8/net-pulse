"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatMoney } from "@/lib/format";
import type { DisplayCurrency, Slice } from "@/lib/compute";

export function AllocationChart({
  slices,
  currency,
}: {
  slices: Slice[];
  currency: DisplayCurrency;
}) {
  if (slices.length === 0) {
    return <p className="text-muted py-10 text-center">尚無足夠市值可繪製配置圖</p>;
  }

  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  return (
    <div className="grid gap-4 md:grid-cols-[220px_1fr] md:items-center">
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="label" innerRadius={62} outerRadius={92} paddingAngle={2}>
              {slices.map((slice) => (
                <Cell key={slice.key} fill={slice.color} stroke="transparent" />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatMoney(Number(value ?? 0), currency)}
              contentStyle={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                color: "var(--text)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? (slice.value / total) * 100 : 0;
          return (
            <li key={slice.key} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
                <span className="truncate">{slice.label}</span>
              </span>
              <span className="num shrink-0 text-muted">
                {pct.toFixed(1)}% · {formatMoney(slice.value, currency)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
