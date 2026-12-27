"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, MailCheck, Send } from "lucide-react";
import { apiRequest, errorMessage } from "@/lib/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const result = await apiRequest<{ ok: boolean; devResetUrl: string | null }>("/api/auth/forgot-password", {
        body: { email },
      });
      setSent(true);
      setDevResetUrl(result.devResetUrl);
    } catch (err) {
      setError(errorMessage(err));
      setFieldErrors((err as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {});
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title="Check your inbox">
          If an account exists for <span className="font-semibold text-foreground">{email}</span>, a password reset link is on its way. The link expires
          shortly and can be used once.
        </Alert>
        {devResetUrl ? (
          <Alert tone="warning" title="Local development mode">
            Email delivery is not configured, so here is your one-time reset link:{" "}
            <Link href={devResetUrl} className="font-semibold text-[#c4b5fd] underline underline-offset-2">
              Reset your password
            </Link>
          </Alert>
        ) : null}
        <Button asChild variant="secondary" className="w-full">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-invalid={Boolean(fieldErrors.email?.length)}
        />
        <FieldError>{fieldErrors.email?.[0]}</FieldError>
      </div>
      <Button type="submit" size="lg" disabled={busy} className="w-full">
        {busy ? <Loader2 className="animate-spin" /> : <Send />}
        {busy ? "Sending…" : "Send reset link"}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-faint">
        <MailCheck className="size-3.5" /> For your privacy, the response is the same whether or not the email exists.
      </p>
    </form>
  );
}
