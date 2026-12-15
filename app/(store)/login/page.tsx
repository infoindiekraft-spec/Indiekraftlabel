import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, authErrorMessage } from "@/features/auth/components/auth-shell";
import { LoginForm } from "@/features/auth/components/auth-forms";
import { FormMessage } from "@/features/auth/components/form-parts";
import { GoogleSignIn } from "@/features/auth/components/google-button";
import { safeNextPath } from "@/lib/safe-redirect";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = safeNextPath(params.next, "/account");
  const error = authErrorMessage(params.error);
  return (
    <>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <GoogleSignIn next={next} />
      <LoginForm next={next} />
    </>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell
      title="Sign in"
      intro="Track orders, save addresses and keep your wishlist across devices."
      footer={
        <>
          New to Indiekraft?{" "}
          <Link href="/signup" className="text-ink underline underline-offset-4">
            Create an account
          </Link>
          . You can also check out as a guest.
        </>
      }
    >
      <Suspense fallback={<div className="h-80" aria-hidden />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
