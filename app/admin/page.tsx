import { Suspense } from "react";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";

export const metadata = { title: "Overview" };

async function Overview() {
  const staff = await requireStaff("/admin");
  return (
    <AdminHeading
      title="Overview"
      intro={`Signed in as ${staff.email ?? "staff"}. Store figures appear here once the dashboard is added.`}
    />
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <Overview />
    </Suspense>
  );
}
