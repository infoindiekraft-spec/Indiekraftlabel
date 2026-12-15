import { ORDER_PROGRESS_STEPS, orderProgressIndex, type OrderStatus } from "@/lib/order-status";

/** Where a paid order is on its way to the customer. Renders nothing for orders off that path. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const reached = orderProgressIndex(status);
  if (reached === null) return null;
  return (
    <ol aria-label="Order progress" className="grid grid-cols-4 gap-2 text-xs sm:text-sm">
      {ORDER_PROGRESS_STEPS.map((step, i) => {
        const done = i <= reached;
        return (
          <li key={step.key} aria-current={i === reached ? "step" : undefined} className="min-w-0">
            <span aria-hidden="true" className={`block h-1 ${done ? "bg-ink" : "bg-line"}`} />
            <span className={`mt-2 block truncate ${done ? "text-ink" : "text-ink-2"}`}>
              {step.label}
              <span className="sr-only">{done ? (i === reached ? " (current)" : " (done)") : " (to come)"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
