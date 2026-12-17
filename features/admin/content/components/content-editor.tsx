"use client";

import Image from "next/image";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import type { ContentImage, ContentKey, ContentOf, PageContent } from "@/features/content/schema";
import { mediaUrl } from "@/lib/media";
import { Checkbox, FormStatus, idleState, Submit, TextArea, TextInput } from "../../components/form";
import { IMAGE_ACCEPT, uploadImage } from "../../media/upload";
import type { AdminFormState } from "../../products/actions";
import { checkContentImage, resetContentBlock, saveContentBlock } from "../actions";
import { joinParagraphs, optionalCta, splitLines, splitParagraphs } from "../format";

type Errors = (path: string) => string | undefined;

/** A photo: upload or replace (checked on the server), with its description. */
function ImageField({ label, hint, value, onChange, error, ratio = "aspect-[4/5]", onRemove }: { label: string; hint: string; value: ContentImage | null; onChange: (v: ContentImage) => void; error: Errors; ratio?: string; onRemove?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setProblem(null);
    const uploaded = await uploadImage("campaigns", file);
    if ("error" in uploaded) setProblem(uploaded.error);
    else {
      const checked = await checkContentImage(uploaded.path);
      if (checked.ok) onChange({ path: uploaded.path, width: checked.width, height: checked.height, alt: value?.alt ?? "" });
      else setProblem(checked.message);
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <fieldset className="space-y-3 border border-line p-4">
      <legend className="px-1 text-micro uppercase tracking-[0.12em]">{label}</legend>
      <div className="flex flex-wrap items-start gap-4">
        <div className={`relative w-32 shrink-0 bg-paper-2 ${ratio}`}>
          {value ? <Image src={mediaUrl(value.path)} alt="" fill sizes="128px" className="object-cover" /> : null}
          {busy ? <span className="absolute inset-0 grid place-items-center bg-paper/70 text-xs">Uploading…</span> : null}
        </div>
        <div className="min-w-48 flex-1 space-y-3">
          <p className="text-xs text-ink-2">{hint} JPG, PNG, WebP or AVIF, up to 10 MB.</p>
          {value?.path.startsWith("/placeholders/") ? <p className="text-xs text-olive">Placeholder: upload your own photo.</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <label className={`${buttonClass("secondary", "h-10!")} cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-50`}>
              {value ? "Replace photo" : "Upload photo"}
              <input ref={input} type="file" accept={IMAGE_ACCEPT} disabled={busy} className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
            </label>
            {onRemove ? <button type="button" onClick={onRemove} className="text-sm text-danger underline underline-offset-4">Remove</button> : null}
          </div>
          {problem ? <p role="alert" className="text-xs text-danger">{problem}</p> : null}
          {error("path") ? <p className="text-xs text-danger">{error("path")}</p> : null}
        </div>
      </div>
      {value ? (
        <TextInput label="Photo description" name="alt" maxLength={200} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} error={error("alt")} hint="Read aloud to people who can't see the photo." />
      ) : null}
    </fieldset>
  );
}

const sub = (err: Errors, prefix: string): Errors => (path) => err(`${prefix}.${path}`);

function CtaFields({ label, value, onChange, err, optional }: { label: string; value: { label: string; href: string }; onChange: (v: { label: string; href: string }) => void; err: Errors; optional?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextInput label={`${label} text`} name="cta_label" maxLength={40} value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} error={err("label")} hint={optional ? "Leave both empty for no button." : undefined} />
      <TextInput label={`${label} link`} name="cta_href" maxLength={300} value={value.href} onChange={(e) => onChange({ ...value, href: e.target.value })} error={err("href")} hint="A page here starting with /, or a full https:// link." />
    </div>
  );
}

const noCta = { label: "", href: "" };

/** Editor for one content block. Saving publishes it at once. */
export function ContentEditor<K extends ContentKey>({ contentKey, initial, saved, policy, viewHref }: { contentKey: K; initial: ContentOf<K>; saved: boolean; policy?: boolean; viewHref: string }) {
  const [value, setValue] = useState<ContentOf<K>>(initial);
  const [state, setState] = useState<AdminFormState>(idleState);
  const [pending, start] = useTransition();
  const [confirmReset, setConfirmReset] = useState(false);
  const fields = state.status === "error" ? state.fields : undefined;
  const err: Errors = (path) => fields?.[path];
  const set = (patch: Record<string, unknown>) => setValue((v) => ({ ...v, ...patch }) as ContentOf<K>);

  function save(toSave: unknown) {
    start(async () => setState(await saveContentBlock(contentKey, toSave)));
  }

  let form: ReactNode;
  let build: () => unknown = () => value;

  switch (contentKey) {
    case "announcement": {
      const v = value as ContentOf<"announcement">;
      form = (
        <>
          <Checkbox label="Show the announcement bar" name="enabled" checked={v.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          <TextInput label="Announcement" name="text" maxLength={120} value={v.text} onChange={(e) => set({ text: e.target.value })} error={err("text")} hint="Short: it shows on one line on phones." />
          <TextInput label="Link (optional)" name="href" maxLength={300} value={v.href} onChange={(e) => set({ href: e.target.value })} error={err("href")} hint="Where a tap goes: a page here starting with /, or a full https:// link." />
        </>
      );
      break;
    }
    case "hero": {
      const v = value as ContentOf<"hero">;
      const headline = v.headline.join("\n");
      const setHeadline = (t: string) => set({ headline: t.split("\n") });
      const secondary = v.secondaryCta ?? noCta;
      build = () => ({ ...v, headline: splitLines(v.headline.join("\n")), secondaryCta: optionalCta(secondary) });
      form = (
        <>
          <TextInput label="Small heading" name="eyebrow" maxLength={60} value={v.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} error={err("eyebrow")} />
          <TextArea label="Headline" name="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} error={err("headline") ?? err("headline.0") ?? err("headline.1") ?? err("headline.2")} hint="One to three short lines; each line animates in on its own." className="[&_textarea]:min-h-24" />
          <TextArea label="Text" name="body" maxLength={300} value={v.body} onChange={(e) => set({ body: e.target.value })} error={err("body")} className="[&_textarea]:min-h-24" />
          <CtaFields label="Main button" value={v.primaryCta} onChange={(c) => set({ primaryCta: c })} err={sub(err, "primaryCta")} />
          <CtaFields label="Second button" optional value={secondary} onChange={(c) => set({ secondaryCta: c })} err={sub(err, "secondaryCta")} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ImageField label="Photo for computers" hint="Landscape, about 16:9 (for example 2400 × 1350 px). Light text sits at the bottom left." ratio="aspect-video" value={v.desktop} onChange={(i) => set({ desktop: i })} error={sub(err, "desktop")} />
            <ImageField label="Photo for phones" hint="Portrait, about 2:3 (for example 1200 × 1800 px)." ratio="aspect-[2/3]" value={v.mobile} onChange={(i) => set({ mobile: i })} error={sub(err, "mobile")} />
          </div>
        </>
      );
      break;
    }
    case "brand_story": {
      const v = value as ContentOf<"brand_story">;
      const cta = v.cta ?? noCta;
      build = () => ({ ...v, body: splitParagraphs(v.body.join("\n\n")), cta: optionalCta(cta) });
      form = (
        <>
          <TextInput label="Small heading" name="eyebrow" maxLength={60} value={v.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} error={err("eyebrow")} />
          <TextInput label="Title" name="title" maxLength={80} value={v.title} onChange={(e) => set({ title: e.target.value })} error={err("title")} />
          <TextArea label="Story" name="body" value={joinParagraphs(v.body)} onChange={(e) => set({ body: e.target.value.split(/\n\s*\n/) })} error={err("body") ?? firstError(fields, "body.")} hint="Up to four paragraphs; leave an empty line between them." />
          <CtaFields label="Button" optional value={cta} onChange={(c) => set({ cta: c })} err={sub(err, "cta")} />
          <ImageField label="Photo" hint="Portrait 4:5 (for example 1400 × 1750 px)." value={v.image} onChange={(i) => set({ image: i })} error={sub(err, "image")} />
        </>
      );
      break;
    }
    case "editorial": {
      const v = value as ContentOf<"editorial">;
      const cta = v.cta ?? noCta;
      build = () => ({ ...v, cta: optionalCta(cta) });
      form = (
        <>
          <TextInput label="Small heading" name="eyebrow" maxLength={60} value={v.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} error={err("eyebrow")} />
          <TextInput label="Title" name="title" maxLength={80} value={v.title} onChange={(e) => set({ title: e.target.value })} error={err("title")} />
          <TextArea label="Text" name="body" maxLength={400} value={v.body} onChange={(e) => set({ body: e.target.value })} error={err("body")} className="[&_textarea]:min-h-24" />
          <CtaFields label="Button" optional value={cta} onChange={(c) => set({ cta: c })} err={sub(err, "cta")} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ImageField label="Tall photo" hint="Portrait 4:5." value={v.tall} onChange={(i) => set({ tall: i })} error={sub(err, "tall")} />
            <ImageField label="Wide photo" hint="Landscape 16:11." ratio="aspect-[16/11]" value={v.wide} onChange={(i) => set({ wide: i })} error={sub(err, "wide")} />
          </div>
        </>
      );
      break;
    }
    case "social": {
      const v = value as ContentOf<"social">;
      const setImages = (images: ContentImage[]) => set({ images });
      form = (
        <>
          <TextInput label="Instagram profile link" name="instagramUrl" type="url" maxLength={80} value={v.instagramUrl} onChange={(e) => set({ instagramUrl: e.target.value })} error={err("instagramUrl")} />
          <TextInput label="Instagram handle" name="instagramHandle" maxLength={31} value={v.instagramHandle} onChange={(e) => set({ instagramHandle: e.target.value })} error={err("instagramHandle")} />
          <div className="space-y-3">
            <p className="text-sm text-ink-2">Homepage photo grid: up to six square photos, each linking to your Instagram. With none, the grid is hidden.</p>
            {v.images.map((image, i) => (
              <div key={`${image.path}-${i}`} className="space-y-2">
                <ImageField label={`Photo ${i + 1}`} hint="Square 1:1." ratio="aspect-square" value={image} onChange={(next) => setImages(v.images.map((x, j) => (j === i ? next : x)))} error={sub(err, `images.${i}`)} onRemove={() => setImages(v.images.filter((_, j) => j !== i))} />
                <div className="flex gap-4 text-sm">
                  <button type="button" disabled={i === 0} onClick={() => setImages(swap(v.images, i, i - 1))} className="underline underline-offset-4 disabled:opacity-40" aria-label={`Move photo ${i + 1} earlier`}>↑ Earlier</button>
                  <button type="button" disabled={i === v.images.length - 1} onClick={() => setImages(swap(v.images, i, i + 1))} className="underline underline-offset-4 disabled:opacity-40" aria-label={`Move photo ${i + 1} later`}>↓ Later</button>
                </div>
              </div>
            ))}
            {v.images.length < 6 ? <NewImage onAdd={(image) => setImages([...v.images, image])} /> : null}
          </div>
        </>
      );
      break;
    }
    default: {
      const v = value as PageContent;
      form = <PageFields value={v} onChange={(next) => setValue(next as ContentOf<K>)} err={err} fields={fields} policy={Boolean(policy)} />;
      build = () => ({ ...v, sections: v.sections.map((s) => ({ heading: s.heading, body: splitParagraphs(s.body.join("\n\n")) })) });
    }
  }

  return (
    <div className="max-w-3xl space-y-8">
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          save(build());
        }}
      >
        <FormStatus state={state} />
        {form}
        <div className="flex flex-wrap items-center gap-4">
          <Submit pending={pending}>Save and publish</Submit>
          <a href={viewHref} target="_blank" rel="noopener noreferrer" className="text-sm underline underline-offset-4">View on the store</a>
        </div>
      </form>
      {saved ? (
        <div className="border-t border-line pt-4">
          {confirmReset ? (
            <div className="space-y-3">
              <p className="text-sm">Go back to the placeholder? Your text is removed and photos no longer used are deleted.</p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={pending} onClick={() => start(async () => { const r = await resetContentBlock(contentKey); setState(r); setConfirmReset(false); if (r.status === "saved") window.location.reload(); })} className={buttonClass("primary", "bg-danger hover:bg-danger/85")}>Use the placeholder</button>
                <button type="button" onClick={() => setConfirmReset(false)} className="text-sm underline underline-offset-4">Keep mine</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmReset(true)} className="text-sm text-danger underline underline-offset-4">Go back to the placeholder…</button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function firstError(fields: Partial<Record<string, string>> | undefined, prefix: string) {
  return fields ? Object.entries(fields).find(([k]) => k.startsWith(prefix))?.[1] : undefined;
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

function NewImage({ onAdd }: { onAdd: (image: ContentImage) => void }) {
  return <ImageField label="Add a photo" hint="Square 1:1." ratio="aspect-square" value={null} onChange={onAdd} error={() => undefined} />;
}

function PageFields({ value, onChange, err, fields, policy }: { value: PageContent; onChange: (v: PageContent) => void; err: Errors; fields: Partial<Record<string, string>> | undefined; policy: boolean }) {
  const set = (patch: Partial<PageContent>) => onChange({ ...value, ...patch });
  const setSection = (i: number, patch: Partial<PageContent["sections"][number]>) => set({ sections: value.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <>
      <TextInput label="Title" name="title" maxLength={100} value={value.title} onChange={(e) => set({ title: e.target.value })} error={err("title")} />
      <TextInput label="Search description" name="description" maxLength={200} value={value.description} onChange={(e) => set({ description: e.target.value })} error={err("description")} hint="Shown by search engines under the title." />
      <TextArea label="Introduction (optional)" name="intro" maxLength={1000} value={value.intro} onChange={(e) => set({ intro: e.target.value })} error={err("intro")} className="[&_textarea]:min-h-20" />
      <div className="space-y-4">
        {value.sections.map((s, i) => (
          <fieldset key={i} className="space-y-3 border border-line p-4">
            <legend className="px-1 text-micro uppercase tracking-[0.12em]">Section {i + 1}</legend>
            <TextInput label="Heading" name={`heading_${i}`} maxLength={120} value={s.heading} onChange={(e) => setSection(i, { heading: e.target.value })} error={err(`sections.${i}.heading`)} />
            <TextArea label="Text" name={`body_${i}`} value={joinParagraphs(s.body)} onChange={(e) => setSection(i, { body: e.target.value.split(/\n\s*\n/) })} error={err(`sections.${i}.body`) ?? firstError(fields, `sections.${i}.body.`)} hint="Leave an empty line between paragraphs." />
            <div className="flex flex-wrap gap-4 text-sm">
              <button type="button" disabled={i === 0} onClick={() => set({ sections: swap(value.sections, i, i - 1) })} className="underline underline-offset-4 disabled:opacity-40" aria-label={`Move section ${i + 1} up`}>↑ Up</button>
              <button type="button" disabled={i === value.sections.length - 1} onClick={() => set({ sections: swap(value.sections, i, i + 1) })} className="underline underline-offset-4 disabled:opacity-40" aria-label={`Move section ${i + 1} down`}>↓ Down</button>
              {value.sections.length > 1 ? <button type="button" onClick={() => set({ sections: value.sections.filter((_, j) => j !== i) })} className="text-danger underline underline-offset-4" aria-label={`Remove section ${i + 1}`}>Remove</button> : null}
            </div>
          </fieldset>
        ))}
        {err("sections") ? <p className="text-xs text-danger">{err("sections")}</p> : null}
        {value.sections.length < 30 ? (
          <button type="button" onClick={() => set({ sections: [...value.sections, { heading: "", body: [""] }] })} className={buttonClass("secondary", "h-10!")}>Add a section</button>
        ) : null}
      </div>
      <Checkbox
        label={policy ? "Reviewed: the owner and a legal reviewer approved this wording" : "Final: the owner approved this wording"}
        name="reviewed"
        checked={value.reviewed}
        onChange={(e) => set({ reviewed: e.target.checked })}
        hint="Hides the draft notice on the page. Leave it unticked while any part is still to be confirmed."
      />
    </>
  );
}
