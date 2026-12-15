import { Suspense } from "react";
import { getStoreSettingsRow, listTeam } from "@/database/admin/settings";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireAdmin } from "@/features/admin/guard";
import { SettingsForm, TeamPanel } from "@/features/admin/settings/components/settings-forms";

export const metadata = { title: "Settings" };

async function Settings() {
  const admin = await requireAdmin("/admin/settings");
  const [settings, team] = await Promise.all([getStoreSettingsRow(), listTeam()]);
  return (
    <div className="space-y-14">
      <section aria-labelledby="settings-store">
        <h2 id="settings-store" className="sr-only">Store settings</h2>
        <SettingsForm settings={settings} />
      </section>
      <section aria-labelledby="settings-team" className="space-y-4">
        <h2 id="settings-team" className="font-display text-2xl">Team</h2>
        <TeamPanel team={team} selfId={admin.id} />
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <AdminHeading title="Settings" intro="Tax, shipping, returns and who can use the admin. Every change is recorded in the audit log." />
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <Settings />
      </Suspense>
    </>
  );
}
