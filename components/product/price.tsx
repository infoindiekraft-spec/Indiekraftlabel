import { discountPercent, formatINR, type Paise } from "@/lib/money";

export function Price({
  price,
  mrp,
  className = "",
}: {
  price: Paise | null;
  mrp: Paise | null;
  className?: string;
}) {
  if (price === null) {
    return <p className={`text-sm text-ink-2 ${className}`}>Price coming soon</p>;
  }
  const off = mrp !== null ? discountPercent(mrp, price) : 0;
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 text-sm ${className}`}>
      <span className={off ? "text-olive" : undefined}>{formatINR(price)}</span>
      {off > 0 && mrp !== null && (
        <>
          <span className="sr-only">, reduced from</span>
          <s className="text-ink-2">{formatINR(mrp)}</s>
          <span className="text-xs text-ink-2">{off}% off</span>
        </>
      )}
    </p>
  );
}
