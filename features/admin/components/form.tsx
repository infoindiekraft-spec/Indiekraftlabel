"use client";

import { startTransition, useActionState, useId, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { FormMessage } from "@/features/auth/components/form-parts";
import type { AdminFormState } from "../products/actions";

/*
 * Form parts for admin editors: labelled, with hint and error wired to the input for
 * screen readers. Ids are unique per instance because Next keeps visited pages mounted.
 */

type Described = { label: string; name: string; error?: string; hint?: ReactNode; labelClassName?: string };

function useDescribed(name: string, error?: string, hint?: ReactNode) {
  const id = `${useId()}-${name}`;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return { id, describedBy };
}

function Help({ id, error, hint }: { id: string; error?: string; hint?: ReactNode }) {
  return (
    <>
      {hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-2">{hint}</p> : null}
      {error ? <p id={`${id}-error`} className="mt-1.5 text-xs text-danger">{error}</p> : null}
    </>
  );
}

const labelClass = "text-micro uppercase tracking-[0.12em]";
const controlClass =
  "mt-2 block w-full border border-line bg-paper px-3 text-base outline-none transition-colors focus:border-ink aria-invalid:border-danger";

export function TextInput({ label, name, error, hint, labelClassName = "", className = "", ...input }: Described & ComponentProps<"input">) {
  const { id, describedBy } = useDescribed(name, error, hint);
  return (
    <div className={className}>
      <label htmlFor={id} className={`${labelClass} ${labelClassName}`}>{label}</label>
      <input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={`${controlClass} h-11`} {...input} />
      <Help id={id} error={error} hint={hint} />
    </div>
  );
}

export function TextArea({ label, name, error, hint, className = "", ...input }: Described & ComponentProps<"textarea">) {
  const { id, describedBy } = useDescribed(name, error, hint);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <textarea id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={`${controlClass} min-h-32 py-2`} {...input} />
      <Help id={id} error={error} hint={hint} />
    </div>
  );
}

export function Select({ label, name, error, hint, className = "", children, ...input }: Described & ComponentProps<"select">) {
  const { id, describedBy } = useDescribed(name, error, hint);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={`${controlClass} h-11`} {...input}>
        {children}
      </select>
      <Help id={id} error={error} hint={hint} />
    </div>
  );
}

export function Checkbox({ label, name, hint, ...input }: { label: string; name: string; hint?: string } & ComponentProps<"input">) {
  const id = `${useId()}-${name}`;
  return (
    <div className="flex items-start gap-3">
      <input id={id} type="checkbox" name={name} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-0.5 size-4 accent-ink" {...input} />
      <div>
        <label htmlFor={id} className="text-sm">{label}</label>
        {hint ? <p id={`${id}-hint`} className="text-xs text-ink-2">{hint}</p> : null}
      </div>
    </div>
  );
}

/**
 * Runs a server action from onSubmit instead of the form's action prop, so a refused save keeps
 * everything the person typed (React resets uncontrolled fields after a form action).
 */
export function useAdminForm(action: (prev: AdminFormState, form: FormData) => Promise<AdminFormState>) {
  const [state, run, pending] = useActionState(action, idleState);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(data));
  };
  return { state, pending, onSubmit };
}

export function Submit({ children, pending, variant = "primary", className = "", pendingLabel = "Saving…", ...rest }: { children: ReactNode; pending: boolean; variant?: "primary" | "secondary" | "ghost"; pendingLabel?: string } & Omit<ComponentProps<"button">, "type">) {
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass(variant, className)} {...rest}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormStatus({ state }: { state: AdminFormState }) {
  if (state.status === "saved") return <FormMessage tone="success">{state.message}</FormMessage>;
  if (state.status === "error" && state.message) return <FormMessage tone="error">{state.message}</FormMessage>;
  return null;
}

export const fieldError = (s: AdminFormState, k: string) => (s.status === "error" ? s.fields?.[k] : undefined);
export const idleState: AdminFormState = { status: "idle" };
