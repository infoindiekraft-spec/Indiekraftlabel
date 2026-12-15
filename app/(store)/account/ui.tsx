import type { ReactNode } from "react";
import { ORDER_STATUS_LABEL, orderStatusTone, type OrderStatus } from "@/lib/order-status";

export function AccountHeading({ title, intro, action }: { title: string; intro?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-display-m">{title}</h1>
        {intro ? <p className="mt-3 text-ink-2">{intro}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatusPill({ status }: { status: OrderStatus }) {
  const tone = orderStatusTone(status);
  const cls = tone === "bad" ? "border-danger text-danger" : tone === "good" ? "border-success text-success" : "border-line text-ink";
  return <span className={`inline-block border px-2 py-0.5 text-[11px] uppercase tracking-[0.12em] ${cls}`}>{ORDER_STATUS_LABEL[status]}</span>;
}

export function Skeleton({ className = "h-40" }: { className?: string }) {
  return <div className={`animate-pulse bg-paper-2 ${className}`} aria-hidden />;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="border border-line px-6 py-10 text-center text-ink-2">{children}</div>;
}

export const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
