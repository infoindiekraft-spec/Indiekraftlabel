import Link from "next/link";
import { getStaffUser } from "../guard";

/** A way into the admin area for staff; renders nothing for everyone else. Reads cookies. */
export async function AdminLink() {
  const staff = await getStaffUser();
  if (!staff) return null;
  return (
    <Link href="/admin" className="mt-6 inline-block text-sm underline underline-offset-4 lg:pl-4">
      Open admin
    </Link>
  );
}
