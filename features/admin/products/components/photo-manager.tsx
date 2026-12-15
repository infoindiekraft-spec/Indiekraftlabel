"use client";

import Image from "next/image";
import { type DragEvent, useId, useRef, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/button";
import type { AdminImage } from "@/database/admin/media";
import { IMAGE_LIMITS, IMAGE_PROBLEM_TEXT, imageProblem, sniffImage } from "@/lib/image-sniff";
import { MEDIA_BUCKET, mediaUrl } from "@/lib/media";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { arrangePhotos, attachUploadedPhoto, removePhoto, replacePhoto, savePhotoDetails, type PhotoResult } from "../image-actions";

/*
 * Photos for one product. Files go from the browser straight to Storage with the staff
 * member's own session, then the server checks the stored bytes and attaches the photo.
 * The first photo is the main photo. Reorder by dragging (desktop) or with the move buttons
 * (keyboard and touch).
 */

const MAX_PHOTOS = 24;
const small =
  "inline-flex h-9 items-center px-2 text-micro uppercase tracking-[0.12em] underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40";
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

type Upload = { key: string; name: string; state: "waiting" | "uploading" | "checking" | "done" | "failed"; message?: string };

const UPLOAD_TEXT: Record<Upload["state"], string> = {
  waiting: "Waiting",
  uploading: "Uploading…",
  checking: "Checking…",
  done: "Added",
  failed: "Not added",
};

/** Checks a file in the browser, puts it in Storage and returns its path. */
async function uploadFile(productId: string, file: File): Promise<{ path: string } | { error: string }> {
  if (file.size > IMAGE_LIMITS.maxBytes) return { error: IMAGE_PROBLEM_TEXT.too_large };
  const image = sniffImage(new Uint8Array(await file.arrayBuffer()));
  const problem = imageProblem(file.size, image);
  if (problem || !image) return { error: IMAGE_PROBLEM_TEXT[problem ?? "not_image"] };
  const db = getBrowserSupabase();
  if (!db) return { error: "Photo storage isn't connected yet." };
  const path = `products/${productId}/${crypto.randomUUID().replaceAll("-", "")}.${image.ext}`;
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: image.type, cacheControl: "31536000", upsert: false });
  if (error) return { error: "The upload didn't go through. Check your connection and try again." };
  return { path };
}

export function PhotoManager({ productId, productName, initialImages }: { productId: string; productName: string; initialImages: AdminImage[] }) {
  const [images, setImages] = useState(initialImages);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();

  function apply(result: PhotoResult, fallback?: AdminImage[]) {
    if (result.ok) setImages(result.images);
    else if (fallback) setImages(fallback);
    setNotice({ ok: result.ok, message: result.message });
    return result.ok;
  }

  function patch(key: string, change: Partial<Upload>) {
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));
  }

  async function addFiles(files: File[]) {
    if (!files.length || busy) return;
    const room = MAX_PHOTOS - images.length;
    const queue = files.map((f, i) => ({ file: f, key: `${Date.now()}-${i}-${f.name}` }));
    setUploads(queue.map(({ file, key }, i) => ({
      key,
      name: file.name,
      state: i < room ? "waiting" : "failed",
      message: i < room ? undefined : `A product can have at most ${MAX_PHOTOS} photos.`,
    })));
    setNotice(null);
    setBusy(true);
    let added = 0;
    for (const { file, key } of queue.slice(0, Math.max(room, 0))) {
      patch(key, { state: "uploading" });
      const uploaded = await uploadFile(productId, file);
      if ("error" in uploaded) {
        patch(key, { state: "failed", message: uploaded.error });
        continue;
      }
      patch(key, { state: "checking" });
      const result = await attachUploadedPhoto(productId, uploaded.path, productName);
      if (result.ok) {
        added += 1;
        setImages(result.images);
        patch(key, { state: "done" });
      } else {
        patch(key, { state: "failed", message: result.message });
      }
    }
    setBusy(false);
    const failed = queue.length - added;
    setNotice({
      ok: failed === 0,
      message: `${added} ${added === 1 ? "photo" : "photos"} added${failed ? `, ${failed} not added (see below)` : ""}.`,
    });
    if (input.current) input.current.value = "";
  }

  function arrange(next: AdminImage[]) {
    const before = images;
    setImages(next);
    startTransition(async () => {
      apply(await arrangePhotos(productId, next.map((i) => i.id)), before);
    });
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= images.length || from === to) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    arrange(next);
  }

  function onDrop(e: DragEvent<HTMLElement>, to: number) {
    e.preventDefault();
    const from = images.findIndex((i) => i.id === dragging);
    setDragging(null);
    if (from >= 0) move(from, to);
  }

  return (
    <div className="space-y-8">
      <div
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDropActive(true);
          }
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setDropActive(false);
          void addFiles([...e.dataTransfer.files]);
        }}
        className={`border border-dashed px-6 py-8 text-center transition-colors ${dropActive ? "border-ink bg-paper-2" : "border-line"}`}
      >
        <p className="text-sm">Drag photos here, or</p>
        <label className={`${buttonClass("secondary")} mt-3 cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-50`}>
          Choose photos
          <input
            ref={input}
            type="file"
            multiple
            accept={ACCEPT}
            disabled={busy || images.length >= MAX_PHOTOS}
            aria-describedby={hintId}
            className="sr-only"
            onChange={(e) => void addFiles([...(e.target.files ?? [])])}
          />
        </label>
        <p id={hintId} className="mx-auto mt-3 max-w-md text-xs text-ink-2">
          JPG, PNG, WebP or AVIF, up to 10 MB each and at least 400 px on a side. Portrait 4:5 fits best (for example 1600 × 2000 px). Up to {MAX_PHOTOS} photos.
        </p>
      </div>

      <div aria-live="polite">
        {notice ? (
          <p role="status" className={`border px-4 py-3 text-sm ${notice.ok ? "border-success text-success" : "border-danger text-danger"}`}>{notice.message}</p>
        ) : null}
        {uploads.length ? (
          <ul aria-label="Uploads" className="mt-3 divide-y divide-line border border-line text-sm">
            {uploads.map((u) => (
              <li key={u.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2">
                <span className="min-w-0 truncate">{u.name}</span>
                <span className={u.state === "failed" ? "text-danger" : u.state === "done" ? "text-success" : "text-ink-2"}>
                  {UPLOAD_TEXT[u.state]}{u.message ? `: ${u.message}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {images.length ? (
        <ol aria-label="Photos, main photo first" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {images.map((image, index) => (
            <PhotoCard
              key={image.id}
              image={image}
              index={index}
              count={images.length}
              productId={productId}
              disabled={busy}
              dragging={dragging === image.id}
              onDragStart={() => setDragging(image.id)}
              onDragEnd={() => setDragging(null)}
              onDrop={(e) => onDrop(e, index)}
              onMove={(to) => move(index, to)}
              onResult={apply}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-ink-2">No photos yet. The store shows a plain panel until you add one.</p>
      )}

      {images.length ? <StorePreview images={images} /> : null}
    </div>
  );
}

function PhotoCard({
  image,
  index,
  count,
  productId,
  disabled,
  dragging,
  onDragStart,
  onDragEnd,
  onDrop,
  onMove,
  onResult,
}: {
  image: AdminImage;
  index: number;
  count: number;
  productId: string;
  disabled: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: (e: DragEvent<HTMLElement>) => void;
  onMove: (to: number) => void;
  onResult: (r: PhotoResult) => boolean;
}) {
  const [alt, setAlt] = useState(image.alt);
  const [colour, setColour] = useState(image.colour ?? "");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [replacing, setReplacing] = useState(false);
  const replaceInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const position = `Photo ${index + 1} of ${count}`;
  const ratio = image.width && image.height ? image.width / image.height : null;
  const cropped = ratio != null && Math.abs(ratio - 0.8) > 0.08;
  const dirty = alt !== image.alt || colour !== (image.colour ?? "");
  const off = disabled || pending || replacing;

  function run(task: () => Promise<PhotoResult>) {
    startTransition(async () => {
      onResult(await task());
    });
  }

  async function replace(file: File | undefined) {
    if (!file) return;
    setReplacing(true);
    const uploaded = await uploadFile(productId, file);
    if ("error" in uploaded) onResult({ ok: false, message: uploaded.error });
    else onResult(await replacePhoto(productId, image.id, uploaded.path));
    setReplacing(false);
    if (replaceInput.current) replaceInput.current.value = "";
  }

  return (
    <li
      aria-label={position}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) onDrop(e);
      }}
      className={`flex flex-row border bg-paper sm:flex-col ${index === 0 ? "border-ink" : "border-line"} ${dragging ? "opacity-40" : ""}`}
    >
      <div
        draggable={!off}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", image.id);
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        className="relative aspect-[4/5] w-28 shrink-0 cursor-grab self-start bg-paper-2 active:cursor-grabbing sm:w-full sm:self-stretch"
        title="Drag to reorder"
      >
        <Image src={mediaUrl(image.storage_path)} alt={image.alt} fill sizes="(min-width: 1024px) 260px, (min-width: 640px) 45vw, 112px" className="object-cover" draggable={false} />
        <span className="absolute left-2 top-2 whitespace-nowrap bg-paper px-2 py-0.5 text-micro uppercase tracking-[0.12em]">
          {index === 0 ? "Main" : index + 1}
        </span>
        {replacing ? <span className="absolute inset-0 grid place-items-center bg-paper/70 text-sm">Replacing…</span> : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3 p-3">
        {cropped ? (
          <p className="text-xs text-ink-2">
            {image.width} × {image.height} px. The store shows photos in 4:5 portrait, so the edges will be cropped.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-1">
          <button type="button" disabled={off || index === 0} onClick={() => onMove(index - 1)} className={small} aria-label={`Move ${position.toLowerCase()} earlier`}>
            ← Earlier
          </button>
          <button type="button" disabled={off || index === count - 1} onClick={() => onMove(index + 1)} className={small} aria-label={`Move ${position.toLowerCase()} later`}>
            Later →
          </button>
          {index > 0 ? (
            <button type="button" disabled={off} onClick={() => onMove(0)} className={small} aria-label={`Make ${position.toLowerCase()} the main photo`}>
              Make main
            </button>
          ) : null}
        </div>

        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => savePhotoDetails(productId, image.id, alt, colour));
          }}
        >
          <div>
            <label htmlFor={`${id}-alt`} className="text-micro uppercase tracking-[0.12em]">Description</label>
            <input
              id={`${id}-alt`}
              value={alt}
              maxLength={200}
              onChange={(e) => setAlt(e.target.value)}
              aria-describedby={`${id}-alt-hint`}
              className="mt-1 block h-10 w-full border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
            />
            <p id={`${id}-alt-hint`} className="mt-1 text-xs text-ink-2">Read aloud to people who can&apos;t see the photo.</p>
          </div>
          <div>
            <label htmlFor={`${id}-colour`} className="text-micro uppercase tracking-[0.12em]">Colour shown</label>
            <input
              id={`${id}-colour`}
              value={colour}
              maxLength={40}
              onChange={(e) => setColour(e.target.value)}
              placeholder="Any"
              className="mt-1 block h-10 w-full border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
            />
          </div>
          {dirty ? (
            <button type="submit" disabled={off} className={buttonClass("secondary")}>
              Save details
            </button>
          ) : null}
        </form>

        <div className="mt-auto flex flex-wrap gap-1 border-t border-line pt-3">
          <label className={`${small} cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-50`}>
            Replace
            <input
              ref={replaceInput}
              type="file"
              accept={ACCEPT}
              disabled={off}
              className="sr-only"
              aria-label={`Replace ${position.toLowerCase()}`}
              onChange={(e) => void replace(e.target.files?.[0])}
            />
          </label>
          {confirming ? (
            <>
              <button type="button" disabled={off} onClick={() => run(() => removePhoto(productId, image.id))} className={`${small} text-danger`}>
                Yes, delete
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={small}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" disabled={off} onClick={() => setConfirming(true)} className={small} aria-label={`Delete ${position.toLowerCase()}`}>
              Delete
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** How the photos sit on the product page, at desktop and phone widths. */
function StorePreview({ images }: { images: AdminImage[] }) {
  const [view, setView] = useState<"desktop" | "mobile">("desktop");
  const main = images[0];
  return (
    <section aria-labelledby="photo-preview-heading" className="border border-line p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 id="photo-preview-heading" className="text-micro uppercase tracking-[0.12em]">Preview on the product page</h3>
        <div role="group" aria-label="Preview size" className="flex">
          {(["desktop", "mobile"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`h-9 border border-line px-3 text-sm capitalize ${view === v ? "border-ink bg-ink text-paper" : ""}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {view === "desktop" ? (
        <div className="grid max-w-sm grid-cols-[40px_1fr] gap-3">
          <ul className="flex flex-col gap-2">
            {images.slice(0, 6).map((img, i) => (
              <li key={img.id} className={`relative aspect-[4/5] bg-paper-2 ${i === 0 ? "outline outline-1 outline-offset-2 outline-ink" : "opacity-70"}`}>
                <Image src={mediaUrl(img.storage_path)} alt="" fill sizes="40px" className="object-cover" />
              </li>
            ))}
          </ul>
          <div className="relative aspect-[4/5] bg-paper-2">
            <Image src={mediaUrl(main.storage_path)} alt={main.alt} fill sizes="(min-width: 640px) 330px, 80vw" className="object-cover" />
          </div>
        </div>
      ) : (
        <div className="mx-auto w-[220px] border-[6px] border-ink bg-paper">
          <div className="relative aspect-[4/5] bg-paper-2">
            <Image src={mediaUrl(main.storage_path)} alt={main.alt} fill sizes="220px" className="object-cover" />
          </div>
          {images.length > 1 ? (
            <div className="flex justify-center gap-1 py-2" aria-hidden>
              {images.slice(0, 8).map((img, i) => (
                <span key={img.id} className={`h-1 rounded-full ${i === 0 ? "w-4 bg-ink" : "w-1 bg-line"}`} />
              ))}
            </div>
          ) : null}
          <div className="space-y-1.5 px-3 pb-4 pt-1" aria-hidden>
            <span className="block h-2 w-3/4 bg-paper-2" />
            <span className="block h-2 w-1/3 bg-paper-2" />
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-2">Changes show in the store straight away for published products.</p>
    </section>
  );
}
