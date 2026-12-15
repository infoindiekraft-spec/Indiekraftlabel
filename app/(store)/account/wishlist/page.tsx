import { AccountWishlist } from "@/features/account/components/account-wishlist";
import { AccountHeading } from "../ui";

export const metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <>
      <AccountHeading title="Wishlist" intro="Saved to your account, on every device you sign in on." />
      <AccountWishlist />
    </>
  );
}
