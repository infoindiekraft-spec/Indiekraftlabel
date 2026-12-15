/**
 * Money is stored and computed as integer paise. Format only at the edge.
 */
export type Paise = number;

const wholeRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const withPaise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function assertPaise(value: number): asserts value is Paise {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid paise amount: ${value}`);
  }
}

export function formatINR(paise: Paise): string {
  assertPaise(paise);
  // Whole rupees show no decimals (₹1,999); otherwise always two (₹1,999.50).
  const formatter = paise % 100 === 0 ? wholeRupees : withPaise;
  return formatter.format(paise / 100);
}

/** Percentage off MRP, rounded down so we never overstate a discount. */
export function discountPercent(mrp: Paise, price: Paise): number {
  assertPaise(mrp);
  assertPaise(price);
  if (mrp === 0 || price >= mrp) return 0;
  return Math.floor(((mrp - price) / mrp) * 100);
}

const compactRupees = new Intl.NumberFormat("en-IN", {
  notation: "compact",
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});

/** Short Indian form for axes and tiles: ₹950, ₹12K, ₹1.5L, ₹1.2Cr. */
export function formatINRCompact(paise: Paise): string {
  assertPaise(paise);
  return compactRupees.format(paise / 100);
}
