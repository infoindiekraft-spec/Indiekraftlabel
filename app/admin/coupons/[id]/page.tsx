import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getAdminCoupon } from "@/database/admin/coupons";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { CouponForm, DeleteCoupon } from "@/features/admin/coupons/components/coupon-form";
import { COUPON_STATE_TEXT, couponState } from "@/features/admin/coupons/format";
import { requireAdmin } from "@/features/admin/guard";
import { idSchema } from "@/features/admin/products/schemas";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Edit coupon" };

async function EditCoupon({ params }: { params: PageProps<"/admin/coupons/[id]">["params"] }) {
  const { id } = await params;
  await requireAdmin(`/admin/coupons/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const coupon = await getAdminCoupon(id);
  if (!coupon) notFound();
  return (
    <>
      <AdminHeading
        title={coupon.code}
        intro={`${COUPON_STATE_TEXT[couponState(coupon, coupon.uses)]} · ${coupon.uses} ${coupon.uses === 1 ? "use" : "uses"}${coupon.discountGiven ? ` · ${formatINR(coupon.discountGiven)} given` : ""}`}
      />
      <div className="space-y-10">
        <CouponForm coupon={coupon} />
        <DeleteCoupon id={coupon.id} used={coupon.uses > 0} />
      </div>
    </>
  );
}

export default function EditCouponPage({ params }: PageProps<"/admin/coupons/[id]">) {
  return (
    <>
      <Link href="/admin/coupons" className="mb-6 inline-block text-sm underline underline-offset-4">← All coupons</Link>
      <Suspense fallback={<AdminSkeleton className="h-96" />}>
        <EditCoupon params={params} />
      </Suspense>
    </>
  );
}
