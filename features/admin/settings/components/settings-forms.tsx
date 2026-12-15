"use client";

import type { StoreSettingsRow } from "@/database/admin/settings";
import { Checkbox, fieldError, FormStatus, Select, Submit, TextInput, useAdminForm } from "../../components/form";
import { rupeesText } from "../../products/format";
import { changeRole, saveSettings } from "../actions";

const heading = "text-micro uppercase tracking-[0.12em]";
const pct = (bp: number) => String(bp / 100);

export function SettingsForm({ settings }: { settings: StoreSettingsRow }) {
  const { state, pending, onSubmit } = useAdminForm(saveSettings);
  const err = (k: string) => fieldError(state, k);
  return (
    <form onSubmit={onSubmit} noValidate className="max-w-3xl space-y-8">
      <FormStatus state={state} />
      <fieldset className="space-y-5">
        <legend className={heading}>GST</legend>
        <p className="text-sm text-ink-2">Confirm these with your accountant. They apply to new carts and orders; placed orders keep their tax.</p>
        <Checkbox label="Listed prices include GST" name="prices_include_gst" defaultChecked={settings.prices_include_gst} hint="Usual for MRP in India. Untick to add GST on top at checkout." />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <TextInput label="Lower rate (%)" name="gst_low_rate" inputMode="decimal" defaultValue={pct(settings.gst_low_rate_bp)} error={err("gst_low_rate_bp")} />
          <TextInput label="Higher rate (%)" name="gst_high_rate" inputMode="decimal" defaultValue={pct(settings.gst_high_rate_bp)} error={err("gst_high_rate_bp")} />
          <TextInput label="Lower rate up to (₹ per piece)" name="gst_threshold" inputMode="decimal" defaultValue={rupeesText(settings.gst_threshold_paise)} error={err("gst_threshold_paise")} hint="Taxable value per piece, after discounts." />
        </div>
      </fieldset>
      <fieldset className="space-y-5">
        <legend className={heading}>Shipping</legend>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <TextInput label="Shipping fee (₹)" name="shipping_fee" inputMode="decimal" defaultValue={rupeesText(settings.shipping_fee_paise)} error={err("shipping_fee_paise")} hint="0 for free shipping on every order." />
          <TextInput label="Free shipping from (₹)" name="free_shipping_min" inputMode="decimal" defaultValue={rupeesText(settings.free_shipping_min_paise)} error={err("free_shipping_min_paise")} hint="Order total after discount. Empty for none." />
        </div>
      </fieldset>
      <fieldset className="space-y-5">
        <legend className={heading}>Returns</legend>
        <TextInput
          label="Return window (days after delivery)"
          name="return_window_days"
          inputMode="numeric"
          defaultValue={settings.return_window_days?.toString() ?? ""}
          error={err("return_window_days")}
          hint="Customers can ask for a return online within this many days of delivery. Empty keeps online returns off (customers contact you). Match it to your return policy page."
          className="max-w-md"
        />
      </fieldset>
      <Submit pending={pending}>Save settings</Submit>
    </form>
  );
}

export type TeamMember = { user_id: string; email: string; full_name: string | null; roles: string[] };

function RemoveRole({ email, role, self }: { email: string; role: string; self: boolean }) {
  const { state, pending, onSubmit } = useAdminForm(changeRole);
  if (self && role === "admin") return <span className="text-xs text-ink-2">{role} (you)</span>;
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="change" value="remove" />
      <span className="text-xs uppercase tracking-[0.12em]">{role}</span>
      <button type="submit" disabled={pending} className="text-xs text-danger underline underline-offset-4 disabled:opacity-40" aria-label={`Remove ${role} from ${email}`}>Remove</button>
      {state.status === "error" ? <span role="alert" className="w-full text-xs text-danger">{state.message}</span> : null}
    </form>
  );
}

export function TeamPanel({ team, selfId }: { team: TeamMember[]; selfId: string }) {
  const { state, pending, onSubmit } = useAdminForm(changeRole);
  return (
    <div className="max-w-3xl space-y-6">
      <ul aria-label="Team" className="divide-y divide-line border-y border-line">
        {team.map((m) => (
          <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <span className="min-w-0 break-all">{m.full_name ? `${m.full_name} · ` : ""}{m.email}</span>
            <span className="flex flex-wrap gap-4">
              {m.roles.map((r) => <RemoveRole key={r} email={m.email} role={r} self={m.user_id === selfId} />)}
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormStatus state={state} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-end">
          <TextInput label="Email of their account" name="email" type="email" autoComplete="off" error={fieldError(state, "email")} />
          <Select label="Role" name="role" defaultValue="staff">
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </Select>
          <Submit pending={pending} variant="secondary">Add to team</Submit>
        </div>
        <p className="text-xs text-ink-2">They must have signed up first. Staff run orders, products, stock and returns; admins can also refund, change coupons, content and settings, manage the team and read the audit log.</p>
      </form>
    </div>
  );
}
