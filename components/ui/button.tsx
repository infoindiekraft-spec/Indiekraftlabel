import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "inverse" | "inverse-outline";

const base =
  "inline-flex items-center justify-center gap-2 text-micro uppercase tracking-[0.12em] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40";
const boxed = "h-12 px-6";

const variants: Record<Variant, string> = {
  primary: `${boxed} bg-ink text-paper hover:bg-ink/85`,
  secondary: `${boxed} border border-ink text-ink hover:bg-ink hover:text-paper`,
  ghost: "text-ink underline-offset-4 hover:underline",
  // For use on dark imagery.
  inverse: `${boxed} bg-paper text-ink hover:bg-paper/85`,
  "inverse-outline": `${boxed} border border-paper text-paper hover:bg-paper hover:text-ink`,
};

export function buttonClass(variant: Variant = "primary", className = "") {
  return `${base} ${variants[variant]} ${className}`;
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={buttonClass(variant, className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className,
  href,
  children,
}: {
  variant?: Variant;
  className?: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}
