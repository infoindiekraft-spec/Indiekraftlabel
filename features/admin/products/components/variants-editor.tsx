"use client";

import { useEffect, useRef, useState } from "react";
import type { AdminProduct } from "@/database/admin/products";
import { SIZE_ORDER, sortSizes } from "@/lib/catalogue";
import { addProductVariants, removeVariant, saveVariant } from "../actions";
import { rupeesText } from "../format";
import { Checkbox, fieldError, FormStatus, Submit, TextInput, useAdminForm } from "../../components/form";

type Variant = AdminProduct["product_variants"][number];

function VariantRow({ productId, variant }: { productId: string; variant: Variant }) {
  const save = useAdminForm(saveVariant);
  const remove = useAdminForm(removeVariant);
  const [confirming, setConfirming] = useState(false);
  const [hex, setHex] = useState(variant.colour_hex ?? "");
  const err = (k: string) => fieldError(save.state, k);
  const reserved = variant.inventory?.reserved ?? 0;
  const heading = `${variant.size} · ${variant.colour}`;

  return (
    <li className="border-t border-line py-5" aria-label={heading}>
      <form onSubmit={save.onSubmit} noValidate className="space-y-4">
        <input type="hidden" name="product_id" value={productId} />
        <input type="hidden" name="variant_id" value={variant.id} />
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="size-4 border border-line" style={{ background: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "transparent" }} />
          <h3 className="font-medium">{heading}</h3>
          {variant.is_active ? null : <span className="text-xs uppercase tracking-[0.12em] text-ink-2">Off</span>}
        </div>
        <FormStatus state={save.state} />
        <div className="grid grid-cols-2 gap-4 @lg:grid-cols-3 @3xl:grid-cols-7">
          <TextInput label="Size" name="size" defaultValue={variant.size} maxLength={20} error={err("size")} />
          <TextInput label="Colour" name="colour" defaultValue={variant.colour} maxLength={40} error={err("colour")} />
          <TextInput label="Swatch" name="colour_hex" value={hex} onChange={(e) => setHex(e.target.value)} placeholder="#1f2a44" maxLength={7} error={err("colour_hex")} />
          <TextInput label="SKU" name="sku" defaultValue={variant.sku} maxLength={64} error={err("sku")} className="col-span-2 @lg:col-span-3 @3xl:col-span-2" />
          <TextInput label="Price (₹)" name="price_override" inputMode="decimal" defaultValue={rupeesText(variant.price_override_paise)} placeholder="Default" error={err("price_override")} />
          <TextInput
            label="Stock"
            name="on_hand"
            inputMode="numeric"
            defaultValue={String(variant.inventory?.on_hand ?? 0)}
            hint={reserved ? `${reserved} held for unpaid orders` : undefined}
            error={err("on_hand")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Checkbox label="On sale" name="is_active" defaultChecked={variant.is_active} />
          <Submit pending={save.pending} variant="secondary" className="h-10 px-4">
            Save size
          </Submit>
          {confirming ? null : (
            <button type="button" onClick={() => setConfirming(true)} className="text-sm text-danger underline underline-offset-4">
              Remove…
            </button>
          )}
        </div>
      </form>
      {confirming ? (
        <form onSubmit={remove.onSubmit} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <input type="hidden" name="product_id" value={productId} />
          <input type="hidden" name="variant_id" value={variant.id} />
          <span>Remove {heading}? Past orders keep their details.</span>
          <Submit pending={remove.pending} pendingLabel="Removing…" className="h-10 bg-danger px-4 hover:bg-danger/85">
            Remove
          </Submit>
          <button type="button" onClick={() => setConfirming(false)} className="underline underline-offset-4">
            Keep
          </button>
        </form>
      ) : null}
      {remove.state.status === "error" ? <div className="mt-3"><FormStatus state={remove.state} /></div> : null}
    </li>
  );
}

function AddSizes({ productId }: { productId: string }) {
  const { state, pending, onSubmit } = useAdminForm(addProductVariants);
  const err = (k: string) => fieldError(state, k);
  const formRef = useRef<HTMLFormElement>(null);
  // Clear the choices once they have been added.
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="@container space-y-5 border border-line p-5">
      <h3 className="font-medium">Add sizes in a colour</h3>
      <input type="hidden" name="product_id" value={productId} />
      <FormStatus state={state} />
      <fieldset aria-describedby={err("sizes") ? "add-sizes-error" : undefined}>
        <legend className="text-micro uppercase tracking-[0.12em]">Sizes</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {SIZE_ORDER.map((size) => (
            <label key={size} className="flex min-w-12 cursor-pointer items-center justify-center border border-line px-3 py-2 text-sm has-checked:border-ink has-checked:bg-ink has-checked:text-paper">
              <input type="checkbox" name="sizes" value={size} className="sr-only" />
              {size}
            </label>
          ))}
        </div>
        {err("sizes") ? <p id="add-sizes-error" className="mt-1.5 text-xs text-danger">{err("sizes")}</p> : null}
      </fieldset>
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
        <TextInput label="Other sizes" name="custom_sizes" hint="Comma separated, e.g. 40, Free size" />
        <TextInput label="Colour" name="colour" maxLength={40} required error={err("colour")} />
        <TextInput label="Swatch" name="colour_hex" placeholder="#1f2a44" maxLength={7} hint="Colour code for the swatch" error={err("colour_hex")} />
        <TextInput label="Stock per size" name="on_hand" inputMode="numeric" defaultValue="0" error={err("on_hand")} />
      </div>
      <Submit pending={pending} pendingLabel="Adding…">
        Add sizes
      </Submit>
    </form>
  );
}

/** Sizes and colours of a product, with price overrides and stock. */
export function VariantsEditor({ product }: { product: AdminProduct }) {
  const order = sortSizes(product.product_variants.map((v) => v.size));
  const variants = [...product.product_variants].sort(
    (a, b) => a.colour.localeCompare(b.colour) || order.indexOf(a.size) - order.indexOf(b.size),
  );
  return (
    <div className="space-y-8">
      {variants.length ? (
        <ul className="@container border-b border-line">
          {variants.map((v) => (
            <VariantRow key={v.id} productId={product.id} variant={v} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-2">No sizes yet. Add the sizes this product comes in, colour by colour.</p>
      )}
      <AddSizes productId={product.id} />
    </div>
  );
}
