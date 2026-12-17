import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1600px] px-gutter ${className}`}>{children}</div>;
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-micro uppercase tracking-[0.12em] text-ink-2 ${className}`}>{children}</p>
  );
}

/** Visible marker for development sample data and mock integrations. */
export function SampleBadge({ label = "Sample" }: { label?: string }) {
  return (
    <span className="inline-block border border-olive bg-paper px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-olive">
      {label}
    </span>
  );
}
