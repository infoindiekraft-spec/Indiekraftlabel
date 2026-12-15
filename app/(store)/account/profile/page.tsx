import { Suspense } from "react";
import { getProfile } from "@/database/account";
import { ChangePasswordForm, ProfileForm } from "@/features/account/components/profile-forms";
import { FormMessage } from "@/features/auth/components/form-parts";
import { requireUser } from "@/features/auth/session";
import { AccountHeading, Skeleton } from "../ui";

export const metadata = { title: "Profile" };

async function Profile() {
  const user = await requireUser("/account/profile");
  const profile = await getProfile(user.id);
  return <ProfileForm profile={profile} email={user.email} />;
}

async function EmailChanged({ searchParams }: { searchParams: PageProps<"/account/profile">["searchParams"] }) {
  const params = await searchParams;
  return params["email-changed"] ? <div className="mb-6"><FormMessage tone="success">Your new email address is confirmed.</FormMessage></div> : null;
}

export default function ProfilePage({ searchParams }: PageProps<"/account/profile">) {
  return (
    <>
      <AccountHeading title="Profile" />
      <Suspense>
        <EmailChanged searchParams={searchParams} />
      </Suspense>
      <div className="max-w-xl">
        <Suspense fallback={<Skeleton className="h-80" />}>
          <Profile />
        </Suspense>
        <section aria-labelledby="password-heading" className="mt-14 border-t border-line pt-8">
          <h2 id="password-heading" className="mb-6 text-micro uppercase tracking-[0.12em]">Password</h2>
          <ChangePasswordForm />
        </section>
      </div>
    </>
  );
}
