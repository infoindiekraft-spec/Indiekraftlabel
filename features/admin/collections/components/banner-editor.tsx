"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { IMAGE_ACCEPT, uploadImage } from "../../media/upload";
import { attachBanner, removeBanner, type CollectionResult } from "../actions";

/** The collection's banner: upload, replace or remove. Shown wide (16:10) on the collection page. */
export function BannerEditor({ collectionId, name, initialBanner }: { collectionId: string; name: string; initialBanner: string | null }) {
  const [banner, setBanner] = useState(initialBanner);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const off = busy || pending;

  function apply(result: CollectionResult) {
    if (result.ok) setBanner(result.banner);
    setNotice({ ok: result.ok, message: result.message });
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setNotice(null);
    const uploaded = await uploadImage("campaigns", file);
    if ("error" in uploaded) setNotice({ ok: false, message: uploaded.error });
    else apply(await attachBanner(collectionId, uploaded.path));
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="space-y-4">
      <div aria-live="polite">
        {notice ? <p role="status" className={`border px-4 py-3 text-sm ${notice.ok ? "border-success text-success" : "border-danger text-danger"}`}>{notice.message}</p> : null}
      </div>
      <div className="relative aspect-[16/10] max-w-xl bg-paper-2">
        {banner ? (
          <Image src={mediaUrl(banner)} alt={`${name} collection banner`} fill sizes="(min-width: 640px) 576px, 100vw" className="object-cover" />
        ) : (
          <p className="grid h-full place-items-center px-6 text-center text-sm text-ink-2">No banner. The collection page shows its name on a plain panel.</p>
        )}
        {off ? <span className="absolute inset-0 grid place-items-center bg-paper/70 text-sm">Saving…</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <label className={`${buttonClass("secondary")} cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-50`}>
          {banner ? "Replace banner" : "Upload banner"}
          <input ref={input} type="file" accept={IMAGE_ACCEPT} disabled={off} className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
        </label>
        {banner ? (
          <button type="button" disabled={off} onClick={() => startTransition(async () => apply(await removeBanner(collectionId)))} className="text-sm underline underline-offset-4 disabled:opacity-40">
            Remove banner
          </button>
        ) : null}
      </div>
      <p className="text-xs text-ink-2">Landscape 16:10 fits best (for example 2400 × 1500 px). JPG, PNG, WebP or AVIF, up to 10 MB.</p>
    </div>
  );
}
