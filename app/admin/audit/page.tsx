import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { AUDIT_PAGE_SIZE, listAuditLog } from "@/database/admin/audit";
import { AUDIT_ENTITIES, auditHref, diffLines, isAuditEntity } from "@/features/admin/audit/format";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireAdmin } from "@/features/admin/guard";

export const metadata = { title: "Audit log" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" });

async function Log({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireAdmin("/admin/audit");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const kind = one(sp.kind);
  const entity = isAuditEntity(kind) ? kind : null;
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { entries, total } = await listAuditLog({ entity, q, page });
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const href = (p: number) => {
    const s = new URLSearchParams();
    if (entity) s.set("kind", entity);
    if (q) s.set("q", q);
    if (p > 1) s.set("page", String(p));
    const t = s.toString();
    return `/admin/audit${t ? `?${t}` : ""}`;
  };

  return (
    <>
      <form role="search" action="/admin/audit" className="mb-6 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-48">
          <label htmlFor="audit-kind" className="text-micro uppercase tracking-[0.12em]">Kind</label>
          <select id="audit-kind" name="kind" defaultValue={entity ?? ""} className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink">
            <option value="">Everything</option>
            {Object.entries(AUDIT_ENTITIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="audit-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="audit-q" name="q" defaultValue={q} placeholder="Action, id, email or detail" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Show</button>
        {q || entity ? <Link href="/admin/audit" className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>
      <p className="mb-2 text-sm text-ink-2">{total} {total === 1 ? "entry" : "entries"}</p>
      {entries.length ? (
        <ol aria-label="Audit entries" className="divide-y divide-line border-y border-line">
          {entries.map((e) => {
            const link = auditHref(e.entity, e.entity_id, e.diff);
            const lines = diffLines(e.diff);
            return (
              <li key={e.id} className="grid grid-cols-1 gap-x-6 gap-y-1 py-4 text-sm md:grid-cols-[13rem_minmax(0,1fr)]">
                <div className="text-ink-2">
                  <time dateTime={e.created_at}>{when.format(new Date(e.created_at))}</time>
                  <p className="break-all">{e.actor_email ?? (e.actor_id ? "Deleted account" : "Script or system")}</p>
                </div>
                <div className="min-w-0">
                  <p>
                    <span className="font-medium">{e.action}</span>
                    {link ? <> · <Link href={link} className="underline underline-offset-4">Open</Link></> : null}
                    {e.entity_id ? <span className="break-all text-ink-2"> · {e.entity_id}</span> : null}
                  </p>
                  {lines.length ? (
                    <ul className="mt-1 space-y-0.5 break-words text-ink-2">
                      {lines.slice(0, 12).map((l, i) => <li key={i}>{l}</li>)}
                      {lines.length > 12 ? <li>and {lines.length - 12} more</li> : null}
                    </ul>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="border-y border-line py-6 text-sm text-ink-2">{q || entity ? "Nothing matches." : "Nothing recorded yet."}</p>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(page - 1)} className="underline underline-offset-4">← Newer</Link> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className="underline underline-offset-4">Older →</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <>
      <AdminHeading
        title="Audit log"
        intro="Who changed what and when: products, prices, stock, photos, collections, coupons, orders, returns, refunds, content, settings and the team. No one can change or delete entries from the store or the admin. Times are India time."
      />
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </>
  );
}
