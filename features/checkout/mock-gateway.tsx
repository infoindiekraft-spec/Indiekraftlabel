"use client";

import { useEffect, useRef, useState } from "react";
import { formatINR } from "@/lib/money";
import type { MockPrompt } from "./use-payment";

/** Stand-in for Razorpay Checkout when the TEST/MOCK provider is active. No money moves. */
export function MockGateway({
  prompt,
  onPay,
  onCancel,
}: {
  prompt: MockPrompt;
  onPay: (outcome: "success" | "failure") => Promise<void>;
  onCancel: () => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => first.current?.focus(), []);
  const run = async (outcome: "success" | "failure") => {
    setWorking(true);
    await onPay(outcome);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mock-pay-title"
        onKeyDown={(e) => e.key === "Escape" && !working && onCancel()}
        className="w-full max-w-sm border-2 border-dashed border-danger bg-paper p-6"
      >
        <p className="text-micro uppercase tracking-[0.12em] text-danger">TEST/MOCK payment · no money moves</p>
        <h2 id="mock-pay-title" className="mt-3 font-display text-2xl">
          Pay {formatINR(prompt.amount)}
        </h2>
        <p className="mt-2 text-sm text-ink-2">
          Order {prompt.orderNumber}. Razorpay keys are not configured, so this development stand-in is used.
        </p>
        <div className="mt-6 space-y-2">
          <button ref={first} type="button" disabled={working} onClick={() => run("success")} className="h-11 w-full bg-ink text-sm text-paper disabled:opacity-40">
            Pay (test)
          </button>
          <button type="button" disabled={working} onClick={() => run("failure")} className="h-11 w-full border border-ink text-sm disabled:opacity-40">
            Decline (test)
          </button>
          <button type="button" disabled={working} onClick={onCancel} className="h-11 w-full text-sm underline underline-offset-4 disabled:opacity-40">
            Close without paying
          </button>
        </div>
      </div>
    </div>
  );
}
