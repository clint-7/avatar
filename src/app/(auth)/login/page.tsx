import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { authMode } from "@/server/env";
import { getSessionUser } from "@/server/auth/session";
import { AuthCard, AuthLink } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { GoogleButton } from "@/components/auth/google-button";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string; checkEmail?: string }>;
}) {
  const sp = await searchParams;
  const user = await getSessionUser();
  if (user && !user.isSuspended) redirect(user.onboardingCompleted ? "/dashboard" : "/onboarding");

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to submit achievements, check your review status and keep climbing."
      footer={
        <>
          New to AVATAR? <AuthLink href="/register">Create a free account</AuthLink>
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
        <LoginForm next={sp.next ?? null} initialError={sp.error ?? null} resetDone={sp.reset === "1"} checkEmail={sp.checkEmail === "1"} />
      </div>
    </AuthCard>
  );
}
