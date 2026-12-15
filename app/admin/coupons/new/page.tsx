import Link from "next/link";
import { Suspense } from "react";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { CouponForm } from "@/features/admin/coupons/components/coupon-form";
import { requireAdmin } from "@/features/admin/guard";

export const metadata = { title: "New coupon" };

async function NewCoupon() {
  await requireAdmin("/admin/coupons/new");
  return <CouponForm />;
}

export default function NewCouponPage() {
  return (
    <>
      <Link href="/admin/coupons" className="mb-6 inline-block text-sm underline underline-offset-4">← All coupons</Link>
      <AdminHeading title="New coupon" intro="Discounts apply to the cart subtotal, before shipping." />
      <Suspense fallback={<AdminSkeleton className="h-96" />}>
        <NewCoupon />
      </Suspense>
    </>
  );
}
