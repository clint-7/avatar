"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, errorMessage } from "@/lib/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, FieldHint, Input, Label } from "@/components/ui/input";

export function ResetPasswordForm({ token, supabaseMode }: { token: string | null; supabaseMode: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirm) {
      setFieldErrors({ confirm: ["Passwords do not match"] });
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await apiRequest("/api/auth/reset-password", {
        body: { token: token ?? "supabase-recovery-session", password },
      });
      toast.success("Password updated. Sign in with your new password.");
      router.push("/login?reset=1");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setFieldErrors((err as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {});
      setBusy(false);
    }
  }

  if (!token && !supabaseMode) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="warning" title="This reset link is incomplete">
          Open the full link from your reset email, or request a new one.
        </Alert>
        <Button asChild variant="secondary" className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div>
        <Label htmlFor="password">New password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          aria-invalid={Boolean(fieldErrors.password?.length)}
        />
        <FieldError>{fieldErrors.password?.[0]}</FieldError>
        <FieldHint>Use at least 8 characters with a letter and a number.</FieldHint>
      </div>
      <div>
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Repeat your new password"
          aria-invalid={Boolean(fieldErrors.confirm?.length)}
        />
        <FieldError>{fieldErrors.confirm?.[0]}</FieldError>
      </div>
      <Button type="submit" size="lg" disabled={busy} className="w-full">
        {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
        {busy ? "Updating password…" : "Set new password"}
      </Button>
    </form>
  );
}
