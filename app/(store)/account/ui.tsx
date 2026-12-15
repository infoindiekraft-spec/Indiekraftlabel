import type { ReactNode } from "react";
export { StatusPill } from "@/features/orders/status-pill";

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

export function Skeleton({ className = "h-40" }: { className?: string }) {
  return <div className={`animate-pulse bg-paper-2 ${className}`} aria-hidden />;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="border border-line px-6 py-10 text-center text-ink-2">{children}</div>;
}

export const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
