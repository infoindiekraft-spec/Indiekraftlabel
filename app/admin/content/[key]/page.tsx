import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSavedContent } from "@/database/admin/content";
import { ContentEditor } from "@/features/admin/content/components/content-editor";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireAdmin } from "@/features/admin/guard";
import { CONTENT_BLOCKS, isContentKey, isPageKey, PAGE_BLOCKS, parseContent } from "@/features/content/schema";

export const metadata = { title: "Edit content" };

async function Editor({ params }: { params: PageProps<"/admin/content/[key]">["params"] }) {
  const { key } = await params;
  await requireAdmin(`/admin/content/${key}`);
  if (!isContentKey(key)) notFound();
  const saved = await getSavedContent(key);
  const { value, valid } = saved ? parseContent(key, saved.data) : { value: CONTENT_BLOCKS[key].fallback, valid: true };
  const page = isPageKey(key) ? PAGE_BLOCKS[key] : null;
  return (
    <>
      <AdminHeading title={CONTENT_BLOCKS[key].label} intro={CONTENT_BLOCKS[key].hint} />
      {!saved ? <p className="mb-6 border border-olive/60 bg-paper-2 px-4 py-3 text-sm text-olive">Showing the placeholder. Replace it with your own words and photos, then save.</p> : null}
      {saved && !valid ? <p role="alert" className="mb-6 border border-danger px-4 py-3 text-sm text-danger">The saved version couldn&apos;t be read, so the store shows the placeholder. Save again to fix it.</p> : null}
      {page?.policy ? (
        <p className="mb-6 text-sm text-ink-2">
          Policies are legal commitments to customers. Have them checked (Consumer Protection (E-Commerce) Rules, 2020; the DPDP Act, 2023 for privacy) before marking them reviewed.
        </p>
      ) : null}
      <ContentEditor key={key} contentKey={key} initial={value} saved={Boolean(saved)} policy={page?.policy} viewHref={page?.path ?? "/"} />
    </>
  );
}

export default function EditContentPage({ params }: PageProps<"/admin/content/[key]">) {
  return (
    <>
      <Link href="/admin/content" className="mb-6 inline-block text-sm underline underline-offset-4">← All content</Link>
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <Editor params={params} />
      </Suspense>
    </>
  );
}
