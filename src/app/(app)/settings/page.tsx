import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { authMode } from "@/server/env";
import { getSettings } from "@/server/services/profiles";
import { PageHeader } from "@/components/ui/empty-state";
import { SettingsForm } from "@/components/settings/settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const settings = await getSettings(user.id);

  return (
    <div>
      <PageHeader
        eyebrow="Settings"
        title="Account & preferences"
        description="Manage your public profile, privacy, notifications, password and personal data. Changes take effect immediately."
      />
      <SettingsForm
        user={{
          username: user.username,
          email: user.email,
          displayName: user.displayName,
          bio: user.bio,
          countryCode: user.countryCode,
          region: user.region,
          avatarUrl: user.avatarUrl,
          role: user.role,
          createdAt: user.createdAt,
        }}
        settings={settings}
        passwordRequired={authMode() === "local"}
      />
    </div>
  );
}
