"use client";

import { useFormStatus } from "react-dom";
import { useId, type ComponentProps, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";

export function Field({
  label,
  name,
  error,
  hint,
  ...input
}: { label: string; name: string; error?: string; hint?: string } & ComponentProps<"input">) {
  // Unique per instance: Next keeps recently visited pages mounted (hidden), so
  // name-based ids would collide across forms.
  const id = `${useId()}-${name}`;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="text-micro uppercase tracking-[0.12em]">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="mt-2 block h-12 w-full border border-line bg-paper px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-danger"
        {...input}
      />
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary" }: { children: ReactNode; variant?: "primary" | "secondary" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass(variant, "w-full")}>
      {pending ? "Please wait…" : children}
    </button>
  );
}

export function FormMessage({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`border px-4 py-3 text-sm ${tone === "error" ? "border-danger text-danger" : "border-success text-success"}`}
    >
      {children}
    </p>
  );
}
