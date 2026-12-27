import type { Metadata } from "next";
import { authMode } from "@/server/env";
import { AuthCard, AuthLink } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const sp = await searchParams;
  return (
    <AuthCard
      title="Choose a new password"
      subtitle="Pick a strong password you don't use anywhere else. You'll be signed out of other sessions."
      footer={
        <>
          Need a new link? <AuthLink href="/forgot-password">Request one</AuthLink>
        </>
      }
    >
      <ResetPasswordForm token={sp.token ?? null} supabaseMode={authMode() === "supabase"} />
    </AuthCard>
  );
}
