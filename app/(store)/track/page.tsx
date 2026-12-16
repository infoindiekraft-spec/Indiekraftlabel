import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { TrackForm } from "@/features/shipping/track-form";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Track an Indiekraft order with its order number and the email or mobile number used at checkout.",
};

export default function TrackPage() {
  return (
    <Container className="py-10 md:py-16">
      <div className="max-w-2xl">
        <h1 className="font-display text-display-l">Track your order</h1>
        <p className="mt-4 text-ink-2">
          Enter your order number (in your confirmation) and the email or mobile number you used at checkout. Signed in?{" "}
          <Link href="/account/orders" className="underline underline-offset-4">See your orders</Link>.
        </p>
        <div className="mt-10">
          <TrackForm />
        </div>
      </div>
    </Container>
  );
}
