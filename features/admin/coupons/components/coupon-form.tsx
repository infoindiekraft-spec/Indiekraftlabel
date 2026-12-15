"use client";

import { useState } from "react";
import type { AdminCoupon } from "@/database/admin/coupons";
import { Checkbox, fieldError, FormStatus, Select, Submit, TextInput, useAdminForm } from "../../components/form";
import { parseRupees, rupeesText } from "../../products/format";
import { removeCoupon, saveCoupon } from "../actions";
import { discountText, istInputValue, parsePercent, percentText } from "../format";

/** Create or edit a coupon (admins only; the server and the database check again). */
export function CouponForm({ coupon }: { coupon?: AdminCoupon }) {
  const { state, pending, onSubmit } = useAdminForm(saveCoupon);
  const [type, setType] = useState<"percent" | "fixed">(coupon?.discount_type ?? "percent");
  const [value, setValue] = useState(coupon ? (coupon.discount_type === "percent" ? percentText(coupon.value) : rupeesText(coupon.value)) : "");
  const [cap, setCap] = useState(rupeesText(coupon?.max_discount_paise));
  const err = (k: string) => fieldError(state, k);

  const typed = type === "percent" ? parsePercent(value) : (parseRupees(value) ?? Number.NaN);
  const capPaise = parseRupees(cap);
  const summary = Number.isNaN(typed) || typed <= 0 ? null : discountText({ discount_type: type, value: typed, max_discount_paise: type === "percent" && capPaise && !Number.isNaN(capPaise) ? capPaise : null });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-3xl space-y-6">
      {coupon ? <input type="hidden" name="id" value={coupon.id} /> : null}
      <FormStatus state={state} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <TextInput label="Code" name="code" required maxLength={32} defaultValue={coupon?.code ?? ""} autoCapitalize="characters" spellCheck={false} error={err("code")} hint="What customers type. Letters, numbers, - and _; not case-sensitive." className="[&_input]:uppercase" />
        <TextInput label="Note for the team" name="description" maxLength={200} defaultValue={coupon?.description ?? ""} error={err("description")} hint="Not shown to customers." />
        <Select label="Discount" name="discount_type" value={type} onChange={(e) => setType(e.target.value as "percent" | "fixed")}>
          <option value="percent">Percentage off</option>
          <option value="fixed">Amount off (₹)</option>
        </Select>
        <TextInput label={type === "percent" ? "Percent off" : "Amount off (₹)"} name="value" required inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} error={err("value")} hint={summary ? `Customers get ${summary}.` : undefined} />
        {type === "percent" ? (
          <TextInput label="Most it can take off (₹)" name="max_discount" inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} error={err("max_discount")} hint="Optional cap on the discount." />
        ) : null}
        <TextInput label="Minimum order (₹)" name="min_cart" inputMode="decimal" defaultValue={coupon?.min_cart_paise ? rupeesText(coupon.min_cart_paise) : ""} error={err("min_cart")} hint="Cart subtotal before the discount. Empty for none." />
        <TextInput label="Starts" name="starts_at" type="datetime-local" defaultValue={istInputValue(coupon?.starts_at)} error={err("starts_at")} hint="India time. Empty to start now." />
        <TextInput label="Ends" name="expires_at" type="datetime-local" defaultValue={istInputValue(coupon?.expires_at)} error={err("expires_at")} hint="India time. Empty for no end." />
        <TextInput label="Total uses" name="usage_limit_total" inputMode="numeric" defaultValue={coupon?.usage_limit_total?.toString() ?? ""} error={err("usage_limit_total")} hint="Empty for no limit." />
        <TextInput label="Uses per customer" name="usage_limit_per_customer" inputMode="numeric" defaultValue={coupon?.usage_limit_per_customer?.toString() ?? ""} error={err("usage_limit_per_customer")} hint="Counted by account and by email. Empty for no limit." />
        <div className="md:col-span-2">
          <Checkbox label="On: customers can use this code" name="is_active" defaultChecked={coupon?.is_active ?? true} hint="Switch off to stop new uses at once; orders already placed keep their discount." />
        </div>
      </div>
      <Submit pending={pending}>{coupon ? "Save coupon" : "Create coupon"}</Submit>
    </form>
  );
}

export function DeleteCoupon({ id, used }: { id: string; used: boolean }) {
  const { state, pending, onSubmit } = useAdminForm(removeCoupon);
  const [confirming, setConfirming] = useState(false);
  if (used) return <p className="border-t border-line pt-4 text-sm text-ink-2">This coupon has been used, so it is kept for order history. Switch it off to stop new uses.</p>;
  return (
    <div className="border-t border-line pt-4">
      <FormStatus state={state} />
      {confirming ? (
        <form onSubmit={onSubmit} className="mt-2 space-y-3">
          <input type="hidden" name="id" value={id} />
          <p className="text-sm">Delete this coupon for good?</p>
          <div className="flex gap-3">
            <Submit pending={pending} pendingLabel="Deleting…" className="bg-danger hover:bg-danger/85">Delete coupon</Submit>
            <button type="button" onClick={() => setConfirming(false)} className="text-sm underline underline-offset-4">Keep it</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="text-sm text-danger underline underline-offset-4">Delete coupon…</button>
      )}
    </div>
  );
}
