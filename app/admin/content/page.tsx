import Link from "next/link";
import { Suspense } from "react";
import { listSavedContent } from "@/database/admin/content";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireAdmin } from "@/features/admin/guard";
import { CONTENT_BLOCKS, PAGE_BLOCKS, type ContentKey } from "@/features/content/schema";

export const metadata = { title: "Content" };

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const HOME: ContentKey[] = ["announcement", "hero", "brand_story", "editorial", "social"];
const PAGES = Object.keys(PAGE_BLOCKS) as ContentKey[];

async function Blocks() {
  await requireAdmin("/admin/content");
  const saved = await listSavedContent();
  const group = (title: string, keys: ContentKey[]) => (
    <section aria-labelledby={`content-${title}`} className="mb-10">
      <h2 id={`content-${title}`} className="text-micro uppercase tracking-[0.12em]">{title}</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {keys.map((key) => {
          const at = saved.get(key);
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
              <div className="min-w-0">
                <Link href={`/admin/content/${key}`} className="font-medium underline-offset-4 hover:underline">{CONTENT_BLOCKS[key].label}</Link>
                <p className="text-sm text-ink-2">{CONTENT_BLOCKS[key].hint}</p>
              </div>
              <span className={`text-sm ${at ? "text-ink-2" : "text-olive"}`}>{at ? `Saved ${when.format(new Date(at))}` : "Placeholder"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
  return (
    <>
      {group("Homepage and every page", HOME)}
      {group("Pages", PAGES)}
    </>
  );
}

export default function ContentPage() {
  return (
    <>
      <AdminHeading
        title="Content"
        intro="Words and photos on the store. Anything not yet saved shows a labelled placeholder. Saving publishes at once. Products and collections are edited in their own sections."
      />
      <Suspense fallback={<AdminSkeleton className="h-[30rem]" />}>
        <Blocks />
      </Suspense>
    </>
  );
}
