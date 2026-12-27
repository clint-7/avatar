import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authMode } from "@/server/env";
import { getSessionUser } from "@/server/auth/session";
import { AuthCard, AuthLink } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";
import { GoogleButton } from "@/components/auth/google-button";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (user && !user.isSuspended) redirect(user.onboardingCompleted ? "/dashboard" : "/onboarding");

  return (
    <AuthCard
      title="Start your ascent"
      subtitle="Create your account, pick a username, and turn real accomplishments into verified XP."
      footer={
        <>
          Already have an account? <AuthLink href="/login">Sign in</AuthLink>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {authMode() === "supabase" ? (
          <>
            <GoogleButton next={sp.next ?? null} />
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">
              <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}
        <RegisterForm next={sp.next ?? null} />
      </div>
    </AuthCard>
  );
}
