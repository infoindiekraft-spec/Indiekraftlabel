import { ORDER_STATUS_LABEL, orderStatusTone, type OrderStatus } from "@/lib/order-status";

export function StatusPill({ status }: { status: OrderStatus }) {
  const tone = orderStatusTone(status);
  const cls = tone === "bad" ? "border-danger text-danger" : tone === "good" ? "border-success text-success" : "border-line text-ink";
  return <span className={`inline-block whitespace-nowrap border px-2 py-0.5 text-[11px] uppercase tracking-[0.12em] ${cls}`}>{ORDER_STATUS_LABEL[status]}</span>;
}
