import type { Metadata } from "next";
import { Container } from "@/components/ui/container";
import { CartPageView } from "@/features/cart/cart-page-view";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default function CartPage() {
  return (
    <Container className="py-10 md:py-16">
      <h1 className="font-display text-display-l">Cart</h1>
      <CartPageView />
    </Container>
  );
}
