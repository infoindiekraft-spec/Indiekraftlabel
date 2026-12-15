import type { ReactNode } from "react";

export function AdminHeading({ title, intro, action }: { title: string; intro?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-display-m [overflow-wrap:anywhere]">{title}</h1>
        {intro ? <p className="mt-3 max-w-2xl text-ink-2">{intro}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function AdminSkeleton({ className = "h-64" }: { className?: string }) {
  return <div className={`animate-pulse bg-paper-2 ${className}`} aria-busy="true" />;
}
