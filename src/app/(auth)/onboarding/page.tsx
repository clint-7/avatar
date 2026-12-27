import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { listSkills } from "@/server/services/profiles";
import { listCategories } from "@/server/services/taxonomy";
import { getAvatarState } from "@/server/avatars";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/onboarding");
  if (user.isSuspended) redirect("/login?error=suspended");
  if (user.onboardingCompleted) redirect("/dashboard");

  const [skills, categories, avatarState] = await Promise.all([listSkills(), listCategories(), getAvatarState(user.id)]);

  return (
    <OnboardingWizard
      initialName={user.displayName}
      email={user.email}
      skills={skills}
      categories={categories}
      avatarState={avatarState}
    />
  );
}
