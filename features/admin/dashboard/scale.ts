/*
 * Axis and comparison helpers for the dashboard (pure, unit-tested).
 */

/** A rounded axis top and evenly spaced ticks (in paise) covering `max`. */
export function niceTicks(maxPaise: number, count = 4): number[] {
  if (maxPaise <= 0) return [0, 100_000, 200_000, 300_000, 400_000].slice(0, count + 1); // ₹0–₹4K when empty
  const rawStep = maxPaise / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rawStep) ?? 10 * magnitude;
  const ticks: number[] = [];
  for (let v = 0; v < maxPaise + step; v += step) {
    ticks.push(Math.round(v));
    if (v >= maxPaise) break;
  }
  return ticks;
}

export type Delta = { direction: "up" | "down" | "flat"; percent: number | null };

/** Change against the previous period; percent is null when there was nothing before. */
export function periodDelta(current: number, previous: number): Delta {
  if (current === previous) return { direction: "flat", percent: previous === 0 ? null : 0 };
  const direction = current > previous ? "up" : "down";
  if (previous === 0) return { direction, percent: null };
  return { direction, percent: Math.round(((current - previous) / previous) * 100) };
}

/** Reads ?range= safely: one of 7, 30, 90; anything else is 30. */
export function parseRange(value: unknown): 7 | 30 | 90 {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return n === 7 || n === 90 ? n : 30;
}
