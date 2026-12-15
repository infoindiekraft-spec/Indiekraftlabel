import { AccountWishlist } from "@/features/account/components/account-wishlist";
import { AccountHeading } from "../ui";

export const metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <>
      <AccountHeading title="Wishlist" intro="Saved on this device." />
      <AccountWishlist />
    </>
  );
}
