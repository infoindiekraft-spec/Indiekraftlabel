"use client";

import { Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { DELIVERY_AREA } from "@/lib/delivery-area";
import { checkCartDelivery, type CheckoutDelivery } from "@/features/shipping/pincode-actions";

/**
 * Delivery estimate for the chosen or typed address. Tells the parent when the PIN code cannot be
 * served, so the order button can wait for another address. Says nothing when shipping is not
 * connected or the provider cannot be asked (orders are never blocked for that).
 */
export function DeliveryEstimate({
  pincode,
  units,
  onUnserviceable,
}: {
  pincode: string;
  units: number;
  onUnserviceable: (pincode: string | null) => void;
}) {
  const valid = /^[1-9][0-9]{5}$/.test(pincode);
  const [result, setResult] = useState<CheckoutDelivery | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!valid) {
      onUnserviceable(null);
      return;
    }
    let live = true;
    const timer = setTimeout(async () => {
      setChecking(true);
      try {
        const r = await checkCartDelivery(pincode);
        if (!live) return;
        setResult(r);
        onUnserviceable(r.status === "unserviceable" ? pincode : null);
      } catch {
        if (live) {
          setResult(null);
          onUnserviceable(null);
        }
      } finally {
        if (live) setChecking(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [pincode, units, valid, onUnserviceable]);

  if (!valid) return null;
  const current = result && "pincode" in result && result.pincode === pincode ? result : null;
  return (
    <div role="status" aria-live="polite" className="min-h-5 text-sm">
      {checking && !current ? <p className="text-ink-2">Checking delivery to {pincode}…</p> : null}
      {current?.status === "serviceable" ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Truck size={16} strokeWidth={1.5} aria-hidden />
          {current.estimate ? (
            <span>
              Estimated delivery by <span className="font-medium">{current.estimate}</span>
            </span>
          ) : (
            <span>We deliver to {pincode}.</span>
          )}
          {current.isMock ? (
            <span className="border border-olive px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-olive">TEST/MOCK estimate</span>
          ) : null}
        </p>
      ) : null}
      {current?.status === "unserviceable" ? (
        <p className="text-danger">Sorry, we can&apos;t deliver to {pincode} yet. We currently deliver across {DELIVERY_AREA.name} only.</p>
      ) : null}
    </div>
  );
}
