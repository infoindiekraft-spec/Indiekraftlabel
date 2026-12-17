"use client";

import { useState, type KeyboardEvent } from "react";
import { formatINR, formatINRCompact } from "@/lib/money";

type Day = { day: string; revenue_paise: number; orders: number };

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * Daily revenue as columns (one series, so no legend). Hover a column, or focus the chart and
 * use the arrow keys, for that day's figures; every value is also in the table view.
 */
export function RevenueChart({ days, ticks }: { days: Day[]; ticks: number[] }) {
  const [active, setActive] = useState<number | null>(null);
  const top = ticks.at(-1) || 1;
  const shown = active === null ? null : days[active];
  // Labels count back from today, so the last day is always labelled and spacing stays even.
  const labelEvery = days.length <= 7 ? 1 : days.length <= 30 ? 7 : 15;
  // Where the tooltip points (0–1 across the plot); it stays inside the chart near the edges.
  const position = active === null ? 0 : (active + 0.5) / days.length;

  function onKeyDown(e: KeyboardEvent) {
    const last = days.length - 1;
    const next =
      e.key === "ArrowRight" ? Math.min((active ?? -1) + 1, last)
      : e.key === "ArrowLeft" ? Math.max((active ?? days.length) - 1, 0)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : e.key === "Escape" ? null
      : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
  }

  return (
    <figure>
      <div className="relative h-60 pl-14">
        {ticks.map((t) => (
          <div key={t} aria-hidden="true" className="absolute inset-x-0 flex items-center" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="w-14 -translate-y-px pr-3 text-right text-xs tabular-nums text-ink-2">{formatINRCompact(t)}</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        ))}
        <div
          role="group"
          tabIndex={0}
          aria-label="Revenue by day. Use the left and right arrow keys to read each day."
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="absolute inset-y-0 left-14 right-0 flex items-end gap-0.5 outline-offset-4"
        >
          {days.map((d, i) => (
            <div
              key={d.day}
              data-day={d.day}
              onPointerEnter={() => setActive(i)}
              className="flex h-full flex-1 items-end justify-center"
            >
              <span
                className={`block w-full max-w-6 rounded-t ${active === i ? "bg-olive" : "bg-ink"}`}
                style={{ height: `${(d.revenue_paise / top) * 100}%` }}
              />
            </div>
          ))}
        </div>
        {shown ? (
          <div
            role="status"
            className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap border border-line bg-paper px-3 py-2 text-sm shadow-sm ${
              position < 0.25 ? "" : position > 0.75 ? "-translate-x-full" : "-translate-x-1/2"
            }`}
            style={{ left: `calc(3.5rem + (100% - 3.5rem) * ${position})` }}
          >
            <strong className="block tabular-nums">{formatINR(shown.revenue_paise)}</strong>
            <span className="block text-ink-2">
              {shown.orders} {shown.orders === 1 ? "order" : "orders"} · {dayLong.format(asDate(shown.day))}
            </span>
          </div>
        ) : null}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-0.5 pl-14 text-xs text-ink-2">
        {days.map((d, i) => (
          <span key={d.day} className="relative flex-1">
            {(days.length - 1 - i) % labelEvery === 0 ? (
              <span
                className={`absolute whitespace-nowrap ${i === days.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}
              >
                {dayLabel.format(asDate(d.day))}
              </span>
            ) : null}
          </span>
        ))}
      </div>
      <details className="mt-8 text-sm">
        <summary className="cursor-pointer underline underline-offset-4">Show as a table</summary>
        <table className="mt-3 w-full max-w-md text-left tabular-nums">
          <caption className="sr-only">Revenue and orders by day</caption>
          <thead className="text-ink-2">
            <tr>
              <th scope="col" className="py-1 font-normal">Day</th>
              <th scope="col" className="py-1 text-right font-normal">Orders</th>
              <th scope="col" className="py-1 text-right font-normal">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">{dayLong.format(asDate(d.day))}</th>
                <td className="py-1 text-right">{d.orders}</td>
                <td className="py-1 text-right">{formatINR(d.revenue_paise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
