import Link from "next/link";
import { Suspense } from "react";
import { listCategoriesForAdmin } from "@/database/admin/products";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { ProductForm } from "@/features/admin/products/components/product-form";

export const metadata = { title: "New product" };

async function NewProduct() {
  await requireStaff("/admin/products/new");
  const categories = await listCategoriesForAdmin();
  return <ProductForm categories={categories} />;
}

export default function NewProductPage() {
  return (
    <>
      <Link href="/admin/products" className="mb-6 inline-block text-sm underline underline-offset-4">← All products</Link>
      <AdminHeading title="New product" intro="Start with the details. Sizes, stock and photos come next." />
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <NewProduct />
      </Suspense>
    </>
  );
}
