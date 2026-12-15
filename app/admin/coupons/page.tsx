import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { listAdminCoupons } from "@/database/admin/coupons";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { COUPON_STATE_TEXT, conditionsText, couponState, discountText, istText } from "@/features/admin/coupons/format";
import { requireStaff } from "@/features/admin/guard";
import { roleAllows } from "@/features/admin/roles";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Coupons" };

async function Coupons({ searchParams }: { searchParams: PageProps<"/admin/coupons">["searchParams"] }) {
  const staff = await requireStaff("/admin/coupons");
  const isAdmin = roleAllows(staff.roles, "admin");
  const [coupons, sp] = await Promise.all([listAdminCoupons(), searchParams]);
  const created = typeof sp.created === "string" ? sp.created : null;

  return (
    <>
      <AdminHeading
        title="Coupons"
        intro={isAdmin ? "Codes customers enter in the cart. Uses count orders that were not cancelled." : "Codes customers enter in the cart. Only admins can create or change coupons."}
        action={isAdmin ? <Link href="/admin/coupons/new" className={buttonClass("primary")}>New coupon</Link> : undefined}
      />
      {created ? <p role="status" className="mb-6 border border-success px-4 py-3 text-sm text-success">Coupon {created} created.</p> : null}
      {sp.deleted ? <p role="status" className="mb-6 border border-success px-4 py-3 text-sm text-success">Coupon deleted.</p> : null}
      {coupons.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {coupons.map((c) => {
            const state = couponState(c, c.uses);
            return (
              <li key={c.id} aria-label={c.code} className="flex flex-wrap items-start gap-x-6 gap-y-2 py-4">
                <div className="min-w-0 flex-1 basis-64">
                  {isAdmin ? (
                    <Link href={`/admin/coupons/${c.id}`} className="font-mono text-base font-medium underline-offset-4 hover:underline">{c.code}</Link>
                  ) : (
                    <span className="font-mono text-base font-medium">{c.code}</span>
                  )}
                  <p className="text-sm">{discountText(c)}</p>
                  <p className="text-xs text-ink-2">
                    {[...conditionsText(c), c.starts_at ? `from ${istText(c.starts_at)}` : null, c.expires_at ? `until ${istText(c.expires_at)}` : null].filter(Boolean).join(" · ") || "No conditions"}
                  </p>
                  {c.description ? <p className="mt-1 text-xs text-ink-2">{c.description}</p> : null}
                </div>
                <div className="text-sm tabular-nums">
                  <p>{c.uses} {c.uses === 1 ? "use" : "uses"}{c.usage_limit_total ? ` of ${c.usage_limit_total}` : ""}</p>
                  {c.discountGiven ? <p className="text-xs text-ink-2">{formatINR(c.discountGiven)} given</p> : null}
                </div>
                <span className={`w-28 text-sm ${state === "live" ? "text-success" : "text-ink-2"}`}>{COUPON_STATE_TEXT[state]}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink-2">No coupons yet.{isAdmin ? " Create one to offer a discount code." : ""}</p>
      )}
    </>
  );
}

export default function CouponsPage({ searchParams }: PageProps<"/admin/coupons">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-96" />}>
      <Coupons searchParams={searchParams} />
    </Suspense>
  );
}
