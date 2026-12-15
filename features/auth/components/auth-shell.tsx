import type { ReactNode } from "react";
import { Container, Eyebrow } from "@/components/ui/container";
import { isSupabaseConfigured } from "@/lib/env.public";

export function AuthShell({
  eyebrow = "Account",
  title,
  intro,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Container className="py-12 md:py-20">
      <div className="mx-auto max-w-md">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-3 font-display text-display-m">{title}</h1>
        {intro ? <p className="mt-4 text-ink-2">{intro}</p> : null}
        <div className="mt-10 space-y-6">
          {isSupabaseConfigured() ? (
            children
          ) : (
            <p role="note" className="border border-line px-4 py-3 text-sm text-ink-2">
              Accounts are not available yet. You can still browse and add items to your bag.
            </p>
          )}
        </div>
        {footer ? <div className="mt-10 border-t border-line pt-6 text-sm text-ink-2">{footer}</div> : null}
      </div>
    </Container>
  );
}

const ERRORS: Record<string, string> = {
  link: "That confirmation link is invalid or has expired. Sign in to get a new one.",
  "reset-link": "That reset link is invalid or has expired. Request a new one below.",
  google: "Google sign-in did not complete. Please try again or use email.",
  unavailable: "Accounts are not available yet.",
};

export function authErrorMessage(code: string | string[] | undefined): string | undefined {
  return typeof code === "string" ? ERRORS[code] : undefined;
}
