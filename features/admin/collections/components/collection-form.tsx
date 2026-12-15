"use client";

import { useState } from "react";
import type { AdminCollection } from "@/database/admin/collections";
import { Checkbox, fieldError, FormStatus, Submit, TextArea, TextInput, useAdminForm } from "../../components/form";
import { slugify } from "../../products/format";
import { removeCollection, saveCollection } from "../actions";

/** Create or edit a collection's name, address, description, visibility, position and SEO. */
export function CollectionForm({ collection }: { collection?: AdminCollection }) {
  const { state, pending, onSubmit } = useAdminForm(saveCollection);
  const [name, setName] = useState(collection?.name ?? "");
  const [slug, setSlug] = useState(collection?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(collection));
  const err = (k: string) => fieldError(state, k);
  const shownSlug = slugTouched ? slug : slugify(name);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {collection ? <input type="hidden" name="id" value={collection.id} /> : null}
      <FormStatus state={state} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <TextInput label="Name" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} error={err("name")} />
        <TextInput
          label="Web address"
          name="slug"
          maxLength={80}
          value={shownSlug}
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
          error={err("slug")}
          hint={<>/collections/{shownSlug || "…"}</>}
        />
        <TextArea label="Description" name="description" maxLength={2000} defaultValue={collection?.description ?? ""} error={err("description")} className="md:col-span-2" hint="Shown at the top of the collection page." />
        <TextInput
          label="Position"
          name="sort_order"
          inputMode="numeric"
          defaultValue={String(collection?.sort_order ?? 0)}
          error={err("sort_order")}
          hint="Lower numbers come first in menus and on the collections page."
        />
        <div className="self-center">
          <Checkbox label="Visible in the store" name="is_visible" defaultChecked={collection?.is_visible ?? true} hint="Hidden collections keep their products but have no page." />
        </div>
        <TextInput label="SEO title" name="seo_title" maxLength={70} defaultValue={collection?.seo_title ?? ""} error={err("seo_title")} hint="Up to 70 characters. Leave empty to use the name." />
        <TextInput label="SEO description" name="seo_description" maxLength={170} defaultValue={collection?.seo_description ?? ""} error={err("seo_description")} hint="Up to 170 characters." />
      </div>
      <Submit pending={pending}>{collection ? "Save collection" : "Create collection"}</Submit>
    </form>
  );
}

export function DeleteCollection({ id }: { id: string }) {
  const { state, pending, onSubmit } = useAdminForm(removeCollection);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="border-t border-line pt-4">
      <FormStatus state={state} />
      {confirming ? (
        <form onSubmit={onSubmit} className="mt-2 space-y-3">
          <input type="hidden" name="id" value={id} />
          <p className="text-sm">Delete this collection? Its products stay in the store; only the grouping and its page go.</p>
          <div className="flex gap-3">
            <Submit pending={pending} pendingLabel="Deleting…" className="bg-danger hover:bg-danger/85">Delete collection</Submit>
            <button type="button" onClick={() => setConfirming(false)} className="text-sm underline underline-offset-4">Keep it</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="text-sm text-danger underline underline-offset-4">
          Delete collection…
        </button>
      )}
    </div>
  );
}
