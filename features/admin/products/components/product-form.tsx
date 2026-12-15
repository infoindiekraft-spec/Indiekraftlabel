"use client";

import { useState, type ReactNode } from "react";
import type { AdminProduct } from "@/database/admin/products";
import { formatINR } from "@/lib/money";
import { saveProduct } from "../actions";
import { discountPercent, parseRupees, priceFromDiscount, rupeesText, slugify } from "../format";
import { Checkbox, fieldError, FormStatus, Select, Submit, TextArea, TextInput, useAdminForm } from "../../components/form";

type Category = { id: string; name: string; is_visible: boolean };

function Fieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-line pt-6">
      <legend className="float-left mb-5 w-full text-micro uppercase tracking-[0.12em] text-ink-2">{legend}</legend>
      <div className="clear-both grid grid-cols-1 gap-5 md:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Create or edit a product's details and prices. Sizes, stock and status are edited separately. */
export function ProductForm({ product, categories }: { product?: AdminProduct; categories: Category[] }) {
  const { state, pending, onSubmit } = useAdminForm(saveProduct);
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [mrp, setMrp] = useState(rupeesText(product?.mrp_paise));
  const [price, setPrice] = useState(rupeesText(product?.price_paise));
  const err = (k: string) => fieldError(state, k);

  const mrpPaise = parseRupees(mrp);
  const pricePaise = parseRupees(price);
  const discount = discountPercent(Number.isNaN(mrpPaise) ? null : mrpPaise, Number.isNaN(pricePaise) ? null : pricePaise);
  const shownSlug = slugTouched ? slug : slugify(name);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-10">
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <FormStatus state={state} />

      <Fieldset legend="Basics">
        <TextInput
          label="Name"
          name="name"
          required
          maxLength={160}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={err("name")}
          className="md:col-span-2"
        />
        <TextInput
          label="Web address"
          name="slug"
          maxLength={80}
          value={shownSlug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          hint={`Shop page: /products/${slugify(shownSlug) || "…"}${product?.status === "active" ? ". Changing it breaks links already shared." : ""}`}
          error={err("slug")}
        />
        <TextInput
          label="SKU"
          name="sku"
          required
          maxLength={40}
          defaultValue={product?.sku ?? ""}
          autoCapitalize="characters"
          hint="Your product code, e.g. IK-OVR-01. Size SKUs are built from it."
          error={err("sku")}
        />
        <Select label="Category" name="category_id" defaultValue={product?.category_id ?? ""} error={err("category_id")}>
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.is_visible ? "" : " (hidden)"}
            </option>
          ))}
        </Select>
      </Fieldset>

      <Fieldset legend="Price">
        <TextInput
          label="Selling price (₹)"
          name="price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          hint="What the customer pays, GST included when the store's prices include GST. Leave empty while the price isn't decided."
          error={err("price")}
        />
        <TextInput
          label="MRP (₹)"
          name="mrp"
          inputMode="decimal"
          value={mrp}
          onChange={(e) => setMrp(e.target.value)}
          hint="Optional. Shown struck through when higher than the selling price."
          error={err("mrp")}
        />
        <div className="md:col-span-2">
          <p className="text-sm" aria-live="polite">
            {discount !== null && pricePaise != null && !Number.isNaN(pricePaise)
              ? `Customers see ${formatINR(pricePaise)}, ${discount}% off MRP.`
              : "No discount shown."}
          </p>
          {mrpPaise != null && !Number.isNaN(mrpPaise) && mrpPaise > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-2">Set the price to</span>
              {[10, 20, 30, 40, 50].map((pc) => (
                <button
                  key={pc}
                  type="button"
                  onClick={() => setPrice(rupeesText(priceFromDiscount(mrpPaise, pc)))}
                  className="border border-line px-2 py-1 hover:border-ink"
                >
                  {pc}% off
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Fieldset>

      <Fieldset legend="Description">
        <TextArea label="Description" name="description" maxLength={5000} defaultValue={product?.description ?? ""} error={err("description")} className="md:col-span-2" />
        <TextInput label="Material" name="material" maxLength={200} defaultValue={product?.material ?? ""} hint="e.g. 100% linen, 180 GSM" error={err("material")} />
        <TextInput label="Care" name="care" maxLength={500} defaultValue={product?.care ?? ""} hint="e.g. Machine wash cold, dry in shade" error={err("care")} />
        <TextInput label="Tags" name="tags" defaultValue={product?.tags.join(", ") ?? ""} hint="Comma separated; used by search. e.g. linen, summer, relaxed fit" error={err("tags")} className="md:col-span-2" />
      </Fieldset>

      <Fieldset legend="Labels">
        <Checkbox label="Featured" name="is_featured" defaultChecked={product?.is_featured ?? false} hint="Shown in the homepage's featured section." />
        <Checkbox label="New arrival" name="is_new_arrival" defaultChecked={product?.is_new_arrival ?? false} hint="Shown with a New badge and in New in." />
        <Checkbox label="Best seller" name="is_best_seller" defaultChecked={product?.is_best_seller ?? false} hint="Shown with a Best seller badge." />
      </Fieldset>

      <Fieldset legend="Search engines">
        <TextInput label="SEO title" name="seo_title" maxLength={70} defaultValue={product?.seo_title ?? ""} hint="Optional, up to 70 characters. Defaults to the name." error={err("seo_title")} />
        <TextInput label="SEO description" name="seo_description" maxLength={170} defaultValue={product?.seo_description ?? ""} hint="Optional, up to 170 characters." error={err("seo_description")} />
      </Fieldset>

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-6">
        <Submit pending={pending}>{product ? "Save details" : "Create draft"}</Submit>
        {product ? null : <p className="text-sm text-ink-2">New products start as drafts, hidden from the store. Add sizes and photos, then publish.</p>}
      </div>
    </form>
  );
}
