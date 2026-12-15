import type { Paise } from "@/lib/money";

/**
 * Order arithmetic, in integer paise, shared by the cart and order creation.
 *
 * - The coupon discount is spread over lines in proportion to their value (largest
 *   remainder, so the parts add up exactly).
 * - GST is worked out per line from the per-piece value after discount: the low rate when
 *   that value (excluding GST) is within the threshold, else the high rate.
 * - Tax-inclusive prices: GST is the part of the price that is tax, r / (1 + r), and the
 *   total does not change. Tax-exclusive prices: GST is added on top.
 * - Shipping is taxed at the highest line rate (it follows the principal supply).
 * - Each amount is rounded half up to the paisa.
 */
export type TaxSettings = {
  pricesIncludeGst: boolean;
  gstLowRateBp: number;
  gstHighRateBp: number;
  gstThreshold: Paise;
  shippingFee: Paise;
  /** Goods total (after discount) at which shipping is free; null = never free. */
  freeShippingMin: Paise | null;
};

export type TotalsLine = { key: string; lineTotal: Paise; quantity: number };

export type LineAmounts = { key: string; discount: Paise; tax: Paise; rateBp: number };

export type Totals = {
  subtotal: Paise;
  discount: Paise;
  shipping: Paise;
  /** GST on goods and shipping. Part of `total` already when `taxInclusive`. */
  tax: Paise;
  taxInclusive: boolean;
  shippingRateBp: number;
  total: Paise;
  lines: LineAmounts[];
  /** How much more (after discount) would make shipping free; null when not applicable. */
  freeShippingRemaining: Paise | null;
};

const roundDiv = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d));

export function allocateDiscount(lineTotals: Paise[], discount: Paise): Paise[] {
  const sum = lineTotals.reduce((a, b) => a + b, 0);
  if (sum <= 0 || discount <= 0) return lineTotals.map(() => 0);
  const d = Math.min(discount, sum);
  const shares = lineTotals.map((t) => Math.floor((t * d) / sum));
  let left = d - shares.reduce((a, b) => a + b, 0);
  const order = lineTotals
    .map((t, i) => ({ i, rem: (t * d) % sum }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    shares[i] += 1;
    left -= 1;
  }
  return shares;
}

/** GST contained in a tax-inclusive amount, or charged on a tax-exclusive one. */
export function gstOn(amount: Paise, rateBp: number, inclusive: boolean): Paise {
  if (amount <= 0 || rateBp <= 0) return 0;
  return inclusive ? roundDiv(amount * rateBp, 10000 + rateBp) : roundDiv(amount * rateBp, 10000);
}

export function lineRate(netLine: Paise, quantity: number, s: TaxSettings): number {
  if (quantity <= 0) return s.gstLowRateBp;
  const perPiece = netLine / quantity;
  const taxable = s.pricesIncludeGst ? (perPiece * 10000) / (10000 + s.gstLowRateBp) : perPiece;
  return taxable <= s.gstThreshold ? s.gstLowRateBp : s.gstHighRateBp;
}

export function computeTotals(lines: TotalsLine[], couponDiscount: Paise, s: TaxSettings): Totals {
  const subtotal = lines.reduce((a, l) => a + l.lineTotal, 0);
  const discounts = allocateDiscount(
    lines.map((l) => l.lineTotal),
    couponDiscount,
  );
  const discount = discounts.reduce((a, b) => a + b, 0);
  const amounts: LineAmounts[] = lines.map((l, i) => {
    const net = l.lineTotal - discounts[i];
    const rateBp = lineRate(net, l.quantity, s);
    return { key: l.key, discount: discounts[i], tax: gstOn(net, rateBp, s.pricesIncludeGst), rateBp };
  });
  const goods = subtotal - discount;
  const freeShip = s.freeShippingMin !== null && goods >= s.freeShippingMin;
  const shipping = lines.length === 0 || freeShip ? 0 : s.shippingFee;
  const shippingRateBp = amounts.reduce((m, a) => Math.max(m, a.rateBp), 0);
  const tax = amounts.reduce((a, l) => a + l.tax, 0) + gstOn(shipping, shippingRateBp, s.pricesIncludeGst);
  return {
    subtotal,
    discount,
    shipping,
    tax,
    taxInclusive: s.pricesIncludeGst,
    shippingRateBp,
    total: goods + shipping + (s.pricesIncludeGst ? 0 : tax),
    lines: amounts,
    freeShippingRemaining:
      s.freeShippingMin !== null && lines.length > 0 && !freeShip && s.shippingFee > 0 ? s.freeShippingMin - goods : null,
  };
}
